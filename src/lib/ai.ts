import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { and, asc, desc, eq, inArray, isNull, lt, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { AI_SECTIONS } from "../config/feeds";
import { getDb, schema } from "../db";

export const AI_MODEL = "claude-haiku-5-5";
export const BATCH_SIZE = 20;
/** 이 횟수만큼 시도해도 결과가 안 나온 기사는 더 이상 보내지 않음 */
export const MAX_ATTEMPTS = 3;

const { articles } = schema;

// 시스템 프롬프트는 고정 (매 호출 동일 → 캐싱에 유리)
const SYSTEM_PROMPT = `당신은 한국 경제 뉴스 편집자입니다. 기사 목록(제목, RSS 요약, 언론사 카테고리)을 받아 기사마다 섹션을 하나 고르고 2~3문장 요약을 씁니다.

섹션 기준:
- 경제: 거시경제, 정부 경제정책, 물가·고용·성장률, 무역, 세금, 산업 전반 동향
- 증권: 주식·채권 시장, 코스피·코스닥, 개별 종목·공모주, 펀드·ETF, 증권사
- 부동산: 아파트·주택·토지 시장, 분양, 재건축·재개발, 전월세, 부동산 정책
- 금융: 은행·보험·카드, 금리·대출, 가계부채, 환율, 가상자산, 금융당국
- 오피니언: 사설, 칼럼, 기고, 인터뷰 형식의 의견 기사
- 기업: 개별 기업의 경영·실적·인사·M&A·투자, 재계 동향 (주가 중심이면 증권)
- 테크: IT, 반도체, AI, 플랫폼, 통신, 바이오·신기술 산업
- 세계: 해외 경제·국제 정세, 외국 정부·기업·시장 소식
- 제외: 경제와 관련 없는 기사 (사건사고, 연예, 스포츠, 정치 공방, 복권 등)

요약 규칙:
- 제목과 RSS 요약에 있는 사실만 사용하고, 없는 수치나 내용을 지어내지 않습니다.
- 2~3문장, 합쳐서 150자 안팎의 한국어 평서문(~다)으로 씁니다.
- 제목을 그대로 반복하지 말고 핵심 사실과 의미를 전달합니다.
- 섹션이 "제외"인 기사는 summary를 빈 문자열로 둡니다.

입력된 모든 id에 대해 정확히 하나씩 결과를 반환합니다.`;

const ResultSchema = z.object({
  results: z.array(
    z.object({
      id: z.number().int(),
      section: z.enum(AI_SECTIONS),
      summary: z.string(),
    }),
  ),
});

export type ProcessStats = {
  batches: number;
  processed: number;
  excluded: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  bySection: Record<string, number>;
};

export class AiAuthError extends Error {}

let client: Anthropic | null = null;
function getClient() {
  // 자격 증명: ANTHROPIC_API_KEY(.env) 또는 `ant auth login` 프로필
  client ??= new Anthropic();
  return client;
}

/** AI 처리 대기 중인 기사 (오래된 것부터가 아니라 최신 기사부터 처리) */
export function pendingArticles(limit: number, skipIds: number[] = []) {
  return getDb()
    .select({
      id: articles.id,
      title: articles.title,
      rssSummary: articles.rssSummary,
      rssCategory: articles.rssCategory,
    })
    .from(articles)
    .where(
      and(
        isNull(articles.processedAt),
        lt(articles.aiAttempts, MAX_ATTEMPTS),
        skipIds.length ? notInArray(articles.id, skipIds) : undefined,
      ),
    )
    .orderBy(desc(articles.publishedAt), asc(articles.id))
    .limit(limit)
    .all();
}

type PendingArticle = ReturnType<typeof pendingArticles>[number];

export function buildUserMessage(batch: PendingArticle[]) {
  const items = batch.map((a) => ({
    id: a.id,
    title: a.title,
    rss_summary: a.rssSummary,
    category: a.rssCategory ?? "",
  }));
  return `다음 기사 ${batch.length}건을 분류하고 요약하세요.\n\n${JSON.stringify(items, null, 1)}`;
}

/** 20건 한 묶음을 Claude에 보내고 결과를 DB에 반영 */
async function processBatch(batch: PendingArticle[], stats: ProcessStats) {
  const db = getDb();
  const ids = batch.map((a) => a.id);
  const bumpAttempts = (targetIds: number[]) => {
    if (targetIds.length === 0) return;
    db.update(articles)
      .set({ aiAttempts: sql`${articles.aiAttempts} + 1` })
      .where(inArray(articles.id, targetIds))
      .run();
  };

  let response;
  try {
    response = await getClient().messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserMessage(batch) }],
      // 분류·짧은 요약이라 깊은 추론은 불필요 → effort low
      output_config: { effort: "low", format: zodOutputFormat(ResultSchema) },
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
      throw new AiAuthError("Claude API 인증 실패: .env의 ANTHROPIC_API_KEY 또는 `ant auth login`을 확인하세요.");
    }
    if (e instanceof Error && /credentials|apiKey|authToken/i.test(e.message)) {
      throw new AiAuthError("Claude API 자격 증명이 없습니다: .env에 ANTHROPIC_API_KEY를 넣거나 `ant auth login`으로 로그인하세요.");
    }
    if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message)) {
      throw new AiAuthError("Claude API 크레딧이 부족합니다: Console의 Billing에서 충전하세요.");
    }
    throw e;
  }

  stats.batches++;
  stats.inputTokens += response.usage.input_tokens;
  stats.outputTokens += response.usage.output_tokens;

  const parsed = response.parsed_output;
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens" || !parsed) {
    console.warn(`[ai] 배치 결과 없음 (stop_reason=${response.stop_reason}) → 다음에 재시도`);
    bumpAttempts(ids);
    stats.failed += ids.length;
    return;
  }

  // 요청한 id만, 중복 없이 반영
  const wanted = new Set(ids);
  const now = new Date();
  const done = new Set<number>();
  db.transaction((tx) => {
    for (const r of parsed.results) {
      if (!wanted.has(r.id) || done.has(r.id)) continue;
      done.add(r.id);
      tx.update(articles)
        .set({
          section: r.section,
          aiSummary: r.summary.trim() || null,
          processedAt: now,
          aiAttempts: sql`${articles.aiAttempts} + 1`,
        })
        .where(eq(articles.id, r.id))
        .run();
      stats.bySection[r.section] = (stats.bySection[r.section] ?? 0) + 1;
      if (r.section === "제외") stats.excluded++;
    }
  });
  stats.processed += done.size;

  // 응답에서 빠진 기사는 시도 횟수만 올려서 다음 실행 때 다시 보냄
  const missing = ids.filter((id) => !done.has(id));
  bumpAttempts(missing);
  stats.failed += missing.length;
}

/**
 * 아직 AI 처리 안 된 기사만 20건씩 처리. 이미 처리한 기사(processed_at 있음)는 다시 보내지 않음.
 * @param limit 이번 실행에서 처리할 최대 기사 수
 */
export async function processPending({ limit = Infinity }: { limit?: number } = {}): Promise<ProcessStats> {
  const stats: ProcessStats = {
    batches: 0,
    processed: 0,
    excluded: 0,
    failed: 0,
    inputTokens: 0,
    outputTokens: 0,
    bySection: {},
  };
  let remaining = limit;
  const seen = new Set<number>();

  while (remaining > 0) {
    // 이번 실행에서 이미 보낸 기사(실패 포함)는 빼고 다음 묶음을 가져옴
    const batch = pendingArticles(Math.min(BATCH_SIZE, remaining), [...seen]);
    if (batch.length === 0) break;
    batch.forEach((a) => seen.add(a.id));
    await processBatch(batch, stats);
    remaining -= batch.length;
  }
  return stats;
}
