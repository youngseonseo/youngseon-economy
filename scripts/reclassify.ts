/**
 * 저장된 기사의 섹션을 현재 규칙(src/lib/classify.ts)으로 다시 계산.
 * 분류 규칙을 바꾼 뒤 한 번 실행하세요. AI로 분류된 기사(processed_at 있음)는 건드리지 않습니다.
 *
 *   npm run reclassify
 */
import { eq, isNull } from "drizzle-orm";
import { FEEDS } from "../src/config/feeds";
import { getDb, schema } from "../src/db";
import { classifyArticle } from "../src/lib/classify";

const { articles } = schema;
const db = getDb();
const feedById = new Map(FEEDS.map((f) => [f.id, f]));
const rows = db.select().from(articles).where(isNull(articles.processedAt)).all();

let changed = 0;
const counts: Record<string, number> = {};
db.transaction((tx) => {
  for (const a of rows) {
    const section = classifyArticle(feedById.get(a.feedId) ?? {}, a.link, a.title);
    counts[section] = (counts[section] ?? 0) + 1;
    if (section !== a.section) {
      tx.update(articles).set({ section }).where(eq(articles.id, a.id)).run();
      changed++;
    }
  }
});

console.log(`\n기사 ${rows.length}건 중 ${changed}건 섹션 변경`);
console.log("섹션별:", Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(" · "), "\n");
