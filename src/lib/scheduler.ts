import cron, { type ScheduledTask } from "node-cron";
import { desc } from "drizzle-orm";
import { getDb, schema } from "../db";
import { AiAuthError, processPending } from "./ai";
import { collectAll, type CollectTrigger } from "./collect";
import { syncSeoulDistricts } from "./district";
import { fillMissingHouseholds } from "./households";
import { hasEcosKey, hasFredKey, marketStale, syncMarket } from "./market";
import { updateRegionStats } from "./region-stats";
import { syncTrends } from "./trends";
import { syncMyRegions } from "./trades";

/** 매시 정각 (한국 시간) */
export const SCHEDULE = "0 * * * *";
const TIMEZONE = "Asia/Seoul";
/** 서버를 켰을 때 마지막 수집이 이보다 오래됐으면 바로 한 번 수집 */
const STARTUP_STALE_MS = 55 * 60_000;

/** 시장 지표 (전일 종가): 아침 7시 30분, 저녁 6시 (한국 시간). 미국은 아침, 한국은 저녁에 전날·당일 값이 올라옴 */
export const MARKET_SCHEDULE = "30 7,18 * * *";

/** MY 관심 단지 실거래가: 매일 아침 6시 30분 (한국 시간) */
export const TRADES_SCHEDULE = "30 6 * * *";

const globalForCron = globalThis as unknown as {
  __newsCron?: ScheduledTask;
  __tradesCron?: ScheduledTask;
  __newsRunning?: boolean;
  __tradesRunning?: boolean;
  __marketCron?: ScheduledTask;
  __marketRunning?: boolean;
};

/** 시장 지표 갱신 (ECOS·FRED 키가 하나도 없으면 건너뜀) */
export async function runMarketSync() {
  if ((!hasEcosKey() && !hasFredKey()) || globalForCron.__marketRunning) return;
  globalForCron.__marketRunning = true;
  try {
    const r = await syncMarket();
    const failed = r.filter((x) => x.error);
    console.log(
      `[scheduler] 시장 지표 갱신: ${r.filter((x) => !x.skipped && !x.error).length}개` +
        (failed.length ? `, 실패 ${failed.map((x) => `${x.id}(${x.error})`).join(", ")}` : ""),
    );
  } catch (e) {
    console.error("[scheduler] 시장 지표 갱신 실패", e);
  } finally {
    globalForCron.__marketRunning = false;
  }
}

/** 관심 단지 세대수·실거래가 + 서울 구별 변동률 갱신 (인증키 없으면 건너뜀) */
export async function runTradesSync() {
  if (!process.env.DATA_GO_KR_SERVICE_KEY?.trim() || globalForCron.__tradesRunning) return;
  globalForCron.__tradesRunning = true;
  try {
    for (const r of await fillMissingHouseholds()) {
      console.log(`[scheduler] 세대수 ${r.aptName}: ${r.households ?? "-"} (${r.note})`);
    }
    for (const r of await syncMyRegions()) {
      console.log(`[scheduler] 실거래가 ${r.lawdCd}: ${r.months}개월, ${r.trades}건${r.error ? `, 오류: ${r.error}` : ""}`);
    }
    // 환금성의 "구 평균" 기준값 (MY 단지가 있는 지역만)
    const codes = new Set(getDb().select({ c: schema.myComplexes.lawdCd }).from(schema.myComplexes).all().map((r) => r.c));
    for (const code of codes) {
      try {
        const s = await updateRegionStats(code);
        console.log(
          `[scheduler] 구 통계 ${code}: 세대수 ${s.progress.fetched}/${s.progress.listed}개 단지 받음, 하락장 분기 ${JSON.parse(s.downturnQuarters).length}개`,
        );
      } catch (e) {
        console.warn(`[scheduler] 구 통계 ${code} 실패, 다음 갱신 때 다시:`, e instanceof Error ? e.message : e);
      }
    }
    const seoul = await syncSeoulDistricts();
    const failed = seoul.filter((r) => r.error);
    console.log(
      `[scheduler] 서울 구별 변동률 갱신: ${seoul.length}개 구, 새로 받은 달 ${seoul.reduce((a, r) => a + r.months, 0)}개` +
        (failed.length ? `, 실패 ${failed.map((r) => `${r.lawdCd}(${r.error})`).join(", ")}` : ""),
    );
  } catch (e) {
    console.error("[scheduler] 실거래가 갱신 실패", e);
  } finally {
    globalForCron.__tradesRunning = false;
  }
}

/** 구별 변동률이 없거나 하루 넘게 지났으면 서버 시작 때 한 번 갱신 */
function districtStale(): boolean {
  const [row] = getDb().select().from(schema.districtChanges).limit(1).all();
  return !row || Date.now() - row.computedAt.getTime() > 24 * 3600_000;
}

/**
 * 1시간마다 도는 전체 파이프라인.
 * 수집(+ 규칙 기반 섹션 분류). AI_ENABLED=1 이면 이어서 AI 분류·요약.
 */
export async function runPipeline(trigger: CollectTrigger) {
  if (globalForCron.__newsRunning) {
    console.log("[scheduler] 이전 실행이 아직 진행 중이라 건너뜀");
    return;
  }
  globalForCron.__newsRunning = true;
  try {
    const s = await collectAll(trigger);
    const failed = s.feeds.filter((f) => !f.ok);
    console.log(
      `[scheduler] ${trigger} 수집 완료: 받은 ${s.itemsSeen}건, 신규 ${s.itemsNew}건` +
        (failed.length ? `, 실패 피드 ${failed.map((f) => f.feedId).join(", ")}` : ""),
    );
    // 주요 뉴스 가산점용 급상승 검색어 (실패해도 뉴스 수집엔 영향 없음)
    try {
      console.log(`[scheduler] 급상승 검색어 ${await syncTrends()}개`);
    } catch (e) {
      console.warn("[scheduler] 급상승 검색어 실패:", e instanceof Error ? e.message : e);
    }

    if (process.env.AI_ENABLED !== "1") return;
    try {
      const ai = await processPending();
      console.log(
        `[scheduler] AI 처리: ${ai.processed}건 (제외 ${ai.excluded}, 실패 ${ai.failed}), 토큰 입력 ${ai.inputTokens} / 출력 ${ai.outputTokens}`,
      );
    } catch (e) {
      // 자격 증명이 없으면 수집만 하고 AI 처리는 다음에
      if (e instanceof AiAuthError) console.warn(`[scheduler] AI 처리 건너뜀: ${e.message}`);
      else console.error("[scheduler] AI 처리 실패", e);
    }
  } catch (e) {
    console.error("[scheduler] 파이프라인 실패", e);
  } finally {
    globalForCron.__newsRunning = false;
  }
}

function lastRunAt(): Date | null {
  const [last] = getDb().select().from(schema.fetchRuns).orderBy(desc(schema.fetchRuns.id)).limit(1).all();
  return last?.startedAt ?? null;
}

/** Next.js 서버 시작 시 한 번 호출 (src/instrumentation.ts). 이미 등록돼 있으면 아무것도 안 함 */
export function startScheduler() {
  if (process.env.DISABLE_SCHEDULER === "1") {
    console.log("[scheduler] DISABLE_SCHEDULER=1 이라 꺼져 있음");
    return;
  }
  if (globalForCron.__newsCron) return;

  globalForCron.__newsCron = cron.schedule(SCHEDULE, () => runPipeline("cron"), {
    name: "news-pipeline",
    timezone: TIMEZONE,
    noOverlap: true,
  });
  console.log(`[scheduler] 등록됨 (${SCHEDULE}, ${TIMEZONE}). 다음 실행: ${globalForCron.__newsCron.getNextRun()?.toLocaleString("ko-KR", { timeZone: TIMEZONE })}`);

  globalForCron.__tradesCron ??= cron.schedule(TRADES_SCHEDULE, runTradesSync, {
    name: "trades-sync",
    timezone: TIMEZONE,
    noOverlap: true,
  });

  globalForCron.__marketCron ??= cron.schedule(MARKET_SCHEDULE, runMarketSync, {
    name: "market-sync",
    timezone: TIMEZONE,
    noOverlap: true,
  });
  if (marketStale()) void runMarketSync();

  if (districtStale()) {
    console.log("[scheduler] 서울 구별 변동률이 없거나 오래돼서 지금 갱신 (처음엔 몇 분 걸림)");
    void runTradesSync();
  }

  const last = lastRunAt();
  if (!last || Date.now() - last.getTime() > STARTUP_STALE_MS) {
    console.log("[scheduler] 마지막 수집이 오래돼서 지금 한 번 실행");
    void runPipeline("startup");
  }
}
