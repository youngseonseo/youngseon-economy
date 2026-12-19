/**
 * 2단계: 수집 1회 실행 (스케줄러가 매시 정각에 하는 일과 같음)
 *
 *   npm run collect
 *
 * 두 번 연속 실행하면 두 번째는 "신규 0건"이 나와야 정상 (중복 제거 확인).
 */
import { DB_PATH } from "../src/db";
import { collectAll } from "../src/lib/collect";

async function main() {
  console.log(`\n📥 수집 시작 → ${DB_PATH}\n`);
  const s = await collectAll("manual");

  for (const f of s.feeds) {
    const line = f.ok
      ? `✅ [${f.source}] ${f.label.padEnd(6)}  받은 ${String(f.seen).padStart(3)}건 · 신규 ${f.inserted}건`
      : `❌ [${f.source}] ${f.label.padEnd(6)}  ${f.error}`;
    console.log(line);
  }

  const sec = ((s.finishedAt.getTime() - s.startedAt.getTime()) / 1000).toFixed(1);
  console.log(`\n합계: 받은 ${s.itemsSeen}건 → 신규 저장 ${s.itemsNew}건 (${sec}s)`);
  console.log("현재 DB 상태는 npm run db:stats 로 확인하세요.\n");
  process.exit(s.feeds.every((f) => f.ok) ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
