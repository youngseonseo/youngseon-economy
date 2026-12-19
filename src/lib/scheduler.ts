import cron, { type ScheduledTask } from "node-cron";
import { desc } from "drizzle-orm";
import { getDb, schema } from "../db";
import { collectAll, type CollectTrigger } from "./collect";

/** 매시 정각 (한국 시간) */
export const SCHEDULE = "0 * * * *";
const TIMEZONE = "Asia/Seoul";
/** 서버를 켰을 때 마지막 수집이 이보다 오래됐으면 바로 한 번 수집 */
const STARTUP_STALE_MS = 55 * 60_000;

const globalForCron = globalThis as unknown as { __newsCron?: ScheduledTask; __newsRunning?: boolean };

/**
 * 1시간마다 도는 전체 파이프라인.
 * 지금은 수집만. 3단계(AI 처리)와 4단계(브리핑)가 여기 이어서 붙음.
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

  const last = lastRunAt();
  if (!last || Date.now() - last.getTime() > STARTUP_STALE_MS) {
    console.log("[scheduler] 마지막 수집이 오래돼서 지금 한 번 실행");
    void runPipeline("startup");
  }
}
