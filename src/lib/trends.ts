/**
 * 구글 트렌드 "한국 급상승 검색어" 공식 RSS (https://trends.google.com/trending/rss?geo=KR)
 * 검색어·대략적 검색량·시작 시각만 저장 (RSS 항목만 사용, 다른 페이지는 읽지 않음)
 */
import { gte, lt } from "drizzle-orm";
import { getDb, schema } from "../db";
import { fetchXml } from "./rss";

export const TRENDS_URL = "https://trends.google.com/trending/rss?geo=KR";
/** 이보다 오래된 급상승 검색어는 지움 */
const KEEP_MS = 3 * 86400_000;

const decode = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

export type TrendItem = { keyword: string; traffic: number; startedAt: Date };

export function parseTrends(xml: string): TrendItem[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, body]) => {
    const title = body.match(/<title>([\s\S]*?)<\/title>/)?.[1];
    const pub = body.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1];
    const traffic = body.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/)?.[1];
    if (!title || !pub) return [];
    const startedAt = new Date(decode(pub));
    if (Number.isNaN(startedAt.getTime())) return [];
    return [{ keyword: decode(title), traffic: Number(decode(traffic ?? "0").replace(/[^\d]/g, "")) || 0, startedAt }];
  });
}

/** 받아서 저장하고 오래된 것 정리. 받은 개수 반환 */
export async function syncTrends(): Promise<number> {
  const { xml } = await fetchXml(TRENDS_URL);
  const items = parseTrends(xml);
  const db = getDb();
  const now = new Date();
  db.transaction((tx) => {
    for (const it of items) {
      tx.insert(schema.trendKeywords)
        .values({ ...it, fetchedAt: now })
        .onConflictDoUpdate({
          target: [schema.trendKeywords.keyword, schema.trendKeywords.startedAt],
          set: { traffic: it.traffic, fetchedAt: now },
        })
        .run();
    }
    tx.delete(schema.trendKeywords).where(lt(schema.trendKeywords.startedAt, new Date(now.getTime() - KEEP_MS))).run();
  });
  return items.length;
}

/** 최근 hours 시간 안에 급상승한 검색어 (검색어별 최대 검색량) */
export function recentTrends(hours: number, now = Date.now()): { keyword: string; traffic: number }[] {
  const rows = getDb()
    .select()
    .from(schema.trendKeywords)
    .where(gte(schema.trendKeywords.startedAt, new Date(now - hours * 3600_000)))
    .all();
  const best = new Map<string, number>();
  for (const r of rows) best.set(r.keyword, Math.max(best.get(r.keyword) ?? 0, r.traffic));
  return [...best].map(([keyword, traffic]) => ({ keyword, traffic }));
}
