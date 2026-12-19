/**
 * (선택 기능, 기본 꺼짐) AI 분류 + 요약 (아직 처리 안 된 기사만, 20건씩)
 * 자동 실행은 .env에 AI_ENABLED=1 을 넣어야 켜짐. 이 스크립트는 수동으로 언제든 실행 가능.
 *
 *   npm run process                  # 대기 중인 기사 전부
 *   npm run process -- --limit 20    # 20건만 (한 배치로 먼저 확인할 때)
 *   npm run process -- --dry-run     # API 호출 없이 보낼 내용만 출력
 *
 * 자격 증명: .env의 ANTHROPIC_API_KEY 또는 `ant auth login`
 * 다시 실행하면 이미 처리한 기사는 건너뛰므로 "처리할 기사 없음"이 나와야 정상.
 */
import { count, isNull } from "drizzle-orm";
import { getDb, schema } from "../src/db";
import { AI_MODEL, AiAuthError, BATCH_SIZE, buildUserMessage, pendingArticles, processPending } from "../src/lib/ai";

try {
  process.loadEnvFile(".env");
} catch {
  // .env 없음 → ant auth login 프로필 등 다른 자격 증명 사용
}

const args = process.argv.slice(2);
const limitArg = args.indexOf("--limit");
const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : Infinity;
const dryRun = args.includes("--dry-run");

async function main() {
  const [{ n: pending }] = getDb()
    .select({ n: count() })
    .from(schema.articles)
    .where(isNull(schema.articles.processedAt))
    .all();
  console.log(`\n🤖 모델 ${AI_MODEL} · 배치 ${BATCH_SIZE}건 · 미처리 ${pending}건${Number.isFinite(limit) ? ` · 이번 실행 최대 ${limit}건` : ""}\n`);

  if (dryRun) {
    const batch = pendingArticles(Math.min(BATCH_SIZE, limit));
    console.log("— 첫 배치로 보낼 메시지 (API 호출 안 함) —\n");
    console.log(buildUserMessage(batch));
    return;
  }

  const t0 = Date.now();
  const s = await processPending({ limit });
  if (s.batches === 0) {
    console.log("처리할 기사 없음 ✅ (이미 처리한 기사는 다시 보내지 않습니다)\n");
    return;
  }

  console.log(`배치 ${s.batches}회 · 처리 ${s.processed}건 (제외 ${s.excluded}건) · 실패 ${s.failed}건 · ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(`토큰: 입력 ${s.inputTokens.toLocaleString()} / 출력 ${s.outputTokens.toLocaleString()}`);
  console.log("섹션별:", Object.entries(s.bySection).map(([k, v]) => `${k} ${v}`).join(" · "));

  const sample = getDb()
    .select()
    .from(schema.articles)
    .orderBy(schema.articles.processedAt)
    .all()
    .filter((a) => a.processedAt && a.section !== "제외")
    .slice(-3);
  console.log("\n예시:");
  for (const a of sample) {
    console.log(`  [${a.section}] ${a.title}`);
    console.log(`     → ${a.aiSummary}`);
  }
  console.log();
}

main().catch((e) => {
  console.error(e instanceof AiAuthError ? `\n❌ ${e.message}\n` : e);
  process.exit(1);
});
