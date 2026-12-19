import "server-only";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { connection } from "next/server";
import { SECTIONS, type Section } from "../config/feeds";
import { getDb, schema } from "../db";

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

/** 최근 N시간 기사 (제외 섹션 빼고) */
export async function getRecent(hours: number, limit: number): Promise<ArticleCardData[]> {
  await connection();
  return getDb()
    .select(cardColumns)
    .from(articles)
    .where(
      and(
        inArray(articles.section, [...SECTIONS]),
        gte(articles.publishedAt, new Date(Date.now() - hours * 3600_000)),
      ),
    )
    .orderBy(desc(articles.publishedAt))
    .limit(limit)
    .all();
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
