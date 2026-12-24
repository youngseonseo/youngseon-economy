import "server-only";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { connection } from "next/server";
import { SECTIONS, type Section } from "../config/feeds";
import { getDb, schema } from "../db";
import { rankTopNews, type TopCluster } from "./top-news";
import { recentTrends } from "./trends";

const { articles, fetchRuns } = schema;

/** 화면에 필요한 칼럼만 */
const cardColumns = {
  id: articles.id,
  title: articles.title,
  link: articles.link,
  source: articles.source,
  section: articles.section,
  rssSummary: articles.rssSummary,
  aiSummary: articles.aiSummary,
  publishedAt: articles.publishedAt,
};

export type ArticleCardData = {
  id: number;
  title: string;
  link: string;
  source: string;
  section: string | null;
  rssSummary: string;
  aiSummary: string | null;
  publishedAt: Date | null;
};

// better-sqlite3는 동기 드라이버라 그냥 두면 빌드 때 결과가 굳어버림.
// connection()으로 "요청이 들어올 때 읽기"로 만들어 항상 최신 기사를 보여줌.

/** 주요 뉴스 기간: 이 시간 안의 기사를 사건별로 묶어 보도 수로 순위 */
export const TOP_NEWS_HOURS = 12;

/** 주요 뉴스: 여러 언론사가 함께 다룬 사건 순 (+ 급상승 검색어, 최신성) */
export async function getTopNews(limit: number): Promise<TopCluster<ArticleCardData>[]> {
  await connection();
  const now = Date.now();
  const windowMs = TOP_NEWS_HOURS * 3600_000;
  const items = getDb()
    .select(cardColumns)
    .from(articles)
    .where(and(inArray(articles.section, [...SECTIONS]), gte(articles.publishedAt, new Date(now - windowMs))))
    .all();
  return rankTopNews(items, recentTrends(24, now), now, windowMs).slice(0, limit);
}

export async function getBySection(section: Section, limit: number): Promise<ArticleCardData[]> {
  await connection();
  return getDb()
    .select(cardColumns)
    .from(articles)
    .where(eq(articles.section, section))
    .orderBy(desc(articles.publishedAt))
    .limit(limit)
    .all();
}

/** 섹션별 최신 기사 몇 건씩 (첫 화면 미리보기) */
export async function getSectionPreviews(perSection: number) {
  await connection();
  const db = getDb();
  return SECTIONS.map((section) => ({
    section,
    articles: db
      .select(cardColumns)
      .from(articles)
      .where(eq(articles.section, section))
      .orderBy(desc(articles.publishedAt))
      .limit(perSection)
      .all(),
  }));
}

/** 마지막 수집 시각 */
export async function getLastUpdated(): Promise<Date | null> {
  await connection();
  const [last] = getDb().select({ at: fetchRuns.finishedAt }).from(fetchRuns).orderBy(desc(fetchRuns.id)).limit(1).all();
  return last?.at ?? null;
}
