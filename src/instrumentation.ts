/**
 * Next.js 서버가 시작될 때 한 번 실행됨 (npm run dev / npm start).
 * 1시간 주기 뉴스 수집 스케줄러를 여기서 켭니다.
 * SQLite·node-cron은 Node.js 런타임에서만 동작하므로 Edge에서는 건너뜀.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startScheduler } = await import("./lib/scheduler");
    startScheduler();
  }
}
