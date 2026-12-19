import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** 수집한 기사. link 가 중복 제거 키 (같은 기사가 여러 피드에 있어도 1건) */
export const articles = sqliteTable(
  "articles",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    link: text("link").notNull().unique(),
    title: text("title").notNull(),
    /** RSS description (요약문). 본문 아님 */
    rssSummary: text("rss_summary").notNull().default(""),
    /** 언론사명 (예: 매일경제) */
    source: text("source").notNull(),
    /** 처음 발견된 피드 ID (src/config/feeds.ts) */
    feedId: text("feed_id").notNull(),
    /** RSS의 <category> 값 (AI 분류 참고용) */
    rssCategory: text("rss_category"),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    fetchedAt: integer("fetched_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),

    // ── 3단계 AI 처리에서 채움 ──
    section: text("section"),
    aiSummary: text("ai_summary"),
    /** null 이면 아직 AI 처리 안 됨 → 이 값으로 재호출 방지 */
    processedAt: integer("processed_at", { mode: "timestamp_ms" }),
    /** AI 처리 시도 횟수. 응답에서 계속 빠지는 기사가 무한 재시도되지 않도록 */
    aiAttempts: integer("ai_attempts").notNull().default(0),
  },
  (t) => [
    index("articles_published_idx").on(t.publishedAt),
    index("articles_section_idx").on(t.section, t.publishedAt),
    index("articles_processed_idx").on(t.processedAt),
  ],
);

/** 수집 실행 기록 (언제 몇 건 들어왔고 어떤 피드가 실패했는지) */
export const fetchRuns = sqliteTable("fetch_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }).notNull(),
  /** 무엇이 실행시켰는지: cron | manual | startup */
  trigger: text("trigger").notNull(),
  feedsOk: integer("feeds_ok").notNull(),
  feedsFailed: integer("feeds_failed").notNull(),
  itemsSeen: integer("items_seen").notNull(),
  itemsNew: integer("items_new").notNull(),
  /** 실패한 피드와 사유 (JSON 문자열) */
  errors: text("errors"),
});

export type Article = typeof articles.$inferSelect;
export type NewArticle = typeof articles.$inferInsert;
