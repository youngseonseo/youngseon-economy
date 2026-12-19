/**
 * DB 상태 요약: 기사 수, 언론사/피드별 건수, AI 미처리 건수, 최근 수집 기록
 *
 *   npm run db:stats
 */
import { count, desc, isNull, max, sql } from "drizzle-orm";
import { DB_PATH, getDb, schema } from "../src/db";

const { articles, fetchRuns } = schema;
const db = getDb();
const fmt = (d: Date | null | undefined) =>
  d ? d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", hour12: false }) : "-";

const [total] = db.select({ n: count(), latest: max(articles.publishedAt) }).from(articles).all();
const [pending] = db.select({ n: count() }).from(articles).where(isNull(articles.processedAt)).all();
const [last6h] = db
  .select({ n: count() })
  .from(articles)
  .where(sql`${articles.publishedAt} >= ${Date.now() - 6 * 3600_000}`)
  .all();

console.log(`\n🗄  ${DB_PATH}\n`);
console.log(`전체 기사      ${total.n}건`);
console.log(`최근 6시간     ${last6h.n}건`);
console.log(`AI 미처리      ${pending.n}건`);
console.log(`가장 최신 기사 ${fmt(total.latest ? new Date(total.latest) : null)}`);

console.log("\n피드별 (처음 발견된 피드 기준):");
const byFeed = db
  .select({ source: articles.source, feedId: articles.feedId, n: count() })
  .from(articles)
  .groupBy(articles.source, articles.feedId)
  .orderBy(desc(count()))
  .all();
for (const r of byFeed) console.log(`  ${r.source} / ${r.feedId.padEnd(16)} ${r.n}건`);

console.log("\n최근 수집 기록:");
const runs = db.select().from(fetchRuns).orderBy(desc(fetchRuns.id)).limit(5).all();
if (runs.length === 0) console.log("  (없음 — npm run collect 를 먼저 실행하세요)");
for (const r of runs) {
  const fail = r.feedsFailed ? ` · 실패 ${r.feedsFailed}` : "";
  console.log(`  #${r.id} ${fmt(r.startedAt)} [${r.trigger}] 피드 ${r.feedsOk}개 성공${fail} · 받은 ${r.itemsSeen} · 신규 ${r.itemsNew}`);
}

console.log("\n최신 기사 5건:");
const recent = db.select().from(articles).orderBy(desc(articles.publishedAt)).limit(5).all();
for (const a of recent) console.log(`  ${fmt(a.publishedAt)}  [${a.source}] ${a.title}`);
console.log();
