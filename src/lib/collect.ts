import { FEEDS, type FeedConfig } from "../config/feeds";
import { getDb, schema } from "../db";
import { classifyArticle } from "./classify";
import { describeError, fetchFeedItems, type RssItem } from "./rss";

export type CollectTrigger = "cron" | "manual" | "startup";

export type FeedResult = {
  feedId: string;
  source: string;
  label: string;
  ok: boolean;
  seen: number;
  inserted: number;
  error?: string;
};

export type CollectSummary = {
  startedAt: Date;
  finishedAt: Date;
  feeds: FeedResult[];
  itemsSeen: number;
  itemsNew: number;
};

/** 기사 목록을 저장. link UNIQUE 로 이미 있는 기사는 건너뜀. 새로 들어간 건수 반환 */
function saveItems(feed: FeedConfig, items: RssItem[]): number {
  const db = getDb();
  if (items.length === 0) return 0;
  const rows = items.map((i) => ({
    link: i.link,
    title: i.title,
    rssSummary: i.summary,
    source: feed.source,
    feedId: feed.id,
    rssCategory: i.category,
    publishedAt: i.publishedAt,
    section: classifyArticle(feed, i.link, i.title),
  }));
  // 한 피드 안에서 같은 링크가 두 번 나와도 안전하도록 트랜잭션 + DO NOTHING
  return db.transaction((tx) => {
    let inserted = 0;
    for (const row of rows) {
      const res = tx.insert(schema.articles).values(row).onConflictDoNothing({ target: schema.articles.link }).run();
      inserted += res.changes;
    }
    return inserted;
  });
}

/**
 * 활성 피드 전체를 수집해서 DB에 저장.
 * 피드 하나가 실패해도 나머지는 계속 진행. 순서대로 저장하므로
 * 여러 피드에 같은 기사가 있으면 FEEDS 배열에서 먼저 나온 피드로 기록됨.
 */
export async function collectAll(trigger: CollectTrigger): Promise<CollectSummary> {
  const startedAt = new Date();
  const feeds = FEEDS.filter((f) => f.enabled);

  // 네트워크 요청은 동시에, DB 저장은 FEEDS 순서대로
  const fetched = await Promise.allSettled(feeds.map((f) => fetchFeedItems(f.url)));

  const results: FeedResult[] = feeds.map((feed, idx) => {
    const r = fetched[idx];
    const base = { feedId: feed.id, source: feed.source, label: feed.label };
    if (r.status === "rejected") {
      return { ...base, ok: false, seen: 0, inserted: 0, error: describeError(r.reason) };
    }
    try {
      return { ...base, ok: true, seen: r.value.length, inserted: saveItems(feed, r.value) };
    } catch (e) {
      return { ...base, ok: false, seen: r.value.length, inserted: 0, error: `DB 저장 실패: ${describeError(e)}` };
    }
  });

  const finishedAt = new Date();
  const summary: CollectSummary = {
    startedAt,
    finishedAt,
    feeds: results,
    itemsSeen: results.reduce((n, r) => n + r.seen, 0),
    itemsNew: results.reduce((n, r) => n + r.inserted, 0),
  };

  const failed = results.filter((r) => !r.ok);
  getDb()
    .insert(schema.fetchRuns)
    .values({
      startedAt,
      finishedAt,
      trigger,
      feedsOk: results.length - failed.length,
      feedsFailed: failed.length,
      itemsSeen: summary.itemsSeen,
      itemsNew: summary.itemsNew,
      errors: failed.length ? JSON.stringify(failed.map((f) => ({ feedId: f.feedId, error: f.error }))) : null,
    })
    .run();

  return summary;
}
