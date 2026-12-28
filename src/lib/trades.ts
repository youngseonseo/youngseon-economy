import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "../db";
import { hangulMatchScore } from "./hangul-match";
import { fetchMonth, MolitError, type MolitTrade } from "./molit";

/** 처음 등록할 때 받아올 기간 */
export const HISTORY_MONTHS = 120;
/** 최근 몇 달은 매번 다시 받음 (신고 기한 30일, 해제 신고 등으로 늦게 바뀌므로) */
const RECENT_MONTHS = 3;
/** 최근 달을 다시 받는 최소 간격 */
const RECENT_REFRESH_MS = 20 * 3600_000;
/** 호출 사이 간격 (공공 API에 부담 주지 않게) */
const CALL_GAP_MS = 150;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 한국 시간 기준 이번 달부터 거꾸로 n개월 (YYYYMM) */
export function recentMonths(n: number, now = new Date()): string[] {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  let y = kst.getUTCFullYear();
  let m = kst.getUTCMonth() + 1;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.push(`${y}${String(m).padStart(2, "0")}`);
    if (--m === 0) {
      m = 12;
      y--;
    }
  }
  return out;
}

function dedupeKey(lawdCd: string, t: MolitTrade): string {
  const complex = t.aptSeq ?? `${t.aptName}|${t.umdName}|${t.jibun}`;
  return [lawdCd, complex, t.dealDate, t.area, t.floor ?? "", t.price].join("|");
}

function saveMonth(lawdCd: string, dealYmd: string, trades: MolitTrade[]) {
  const db = getDb();
  db.transaction((tx) => {
    for (const t of trades) {
      tx.insert(schema.aptTrades)
        .values({ lawdCd, ...t, dedupeKey: dedupeKey(lawdCd, t) })
        // 이미 있는 거래가 나중에 해제(취소)되면 표시만 갱신
        .onConflictDoUpdate({ target: schema.aptTrades.dedupeKey, set: { cancelled: t.cancelled } })
        .run();
    }
    tx.insert(schema.tradeMonths)
      .values({ lawdCd, dealYmd, fetchedAt: new Date(), count: trades.length })
      .onConflictDoUpdate({
        target: [schema.tradeMonths.lawdCd, schema.tradeMonths.dealYmd],
        set: { fetchedAt: new Date(), count: trades.length },
      })
      .run();
  });
}

/** 아직 안 받았거나 다시 받아야 하는 달 */
export function monthsToFetch(lawdCd: string, months: number, now = new Date()): string[] {
  const done = new Map(
    getDb()
      .select()
      .from(schema.tradeMonths)
      .where(eq(schema.tradeMonths.lawdCd, lawdCd))
      .all()
      .map((r) => [r.dealYmd, r.fetchedAt.getTime()]),
  );
  return recentMonths(months, now).filter((ym, i) => {
    const at = done.get(ym);
    if (at === undefined) return true;
    return i < RECENT_MONTHS && now.getTime() - at > RECENT_REFRESH_MS;
  });
}

export type SyncResult = { lawdCd: string; months: number; trades: number; error?: string };

const globalForSync = globalThis as unknown as { __tradeSyncing?: Set<string> };
const syncing = (globalForSync.__tradeSyncing ??= new Set());

export const isSyncing = (lawdCd: string) => syncing.has(lawdCd);

/**
 * 한 시군구의 실거래가를 최근 months개월치 받아 저장.
 * 이미 받은 과거 달은 건너뛰므로 여러 번 불러도 호출이 늘지 않음.
 */
export async function syncRegion(
  lawdCd: string,
  months = HISTORY_MONTHS,
  onProgress?: (done: number, total: number) => void,
): Promise<SyncResult> {
  if (syncing.has(lawdCd)) return { lawdCd, months: 0, trades: 0, error: "이미 받아오는 중" };
  syncing.add(lawdCd);
  const todo = monthsToFetch(lawdCd, months);
  let trades = 0;
  let fetched = 0;
  try {
    for (const ym of todo) {
      try {
        const rows = await fetchMonth(lawdCd, ym);
        saveMonth(lawdCd, ym, rows);
        trades += rows.length;
        fetched++;
      } catch (e) {
        // 인증키·한도 문제는 계속해도 소용없으니 중단, 일시 오류는 그 달만 건너뜀 (다음에 다시 시도)
        if (e instanceof MolitError && e.fatal) throw e;
        console.warn(`[trades] ${lawdCd} ${ym} 실패: ${e instanceof Error ? e.message : e}`);
      }
      onProgress?.(fetched, todo.length);
      await sleep(CALL_GAP_MS);
    }
    return { lawdCd, months: fetched, trades };
  } catch (e) {
    return { lawdCd, months: fetched, trades, error: e instanceof Error ? e.message : String(e) };
  } finally {
    syncing.delete(lawdCd);
  }
}

/** MY 단지가 있는 모든 지역 갱신 (하루 1번 스케줄러가 호출) */
export async function syncMyRegions(): Promise<SyncResult[]> {
  const codes = getDb()
    .selectDistinct({ lawdCd: schema.myComplexes.lawdCd })
    .from(schema.myComplexes)
    .all()
    .map((r) => r.lawdCd);
  const results: SyncResult[] = [];
  for (const code of codes) {
    const r = await syncRegion(code);
    results.push(r);
    if (r.error && /인증키|공공데이터포털 오류/.test(r.error)) break;
  }
  return results;
}

/** 받아 둔 달 수 (10년치 중 얼마나 받았는지 표시용) */
export function monthsLoaded(lawdCd: string): number {
  const [r] = getDb()
    .select({ n: sql<number>`count(*)` })
    .from(schema.tradeMonths)
    .where(eq(schema.tradeMonths.lawdCd, lawdCd))
    .all();
  return r?.n ?? 0;
}

export type ComplexCandidate = {
  aptSeq: string | null;
  aptName: string;
  umdName: string;
  jibun: string;
  buildYear: number | null;
  deals: number;
  lastDeal: string;
};

/**
 * 받아 둔 거래 데이터에서 단지 이름 검색.
 * 입력 중인 글자("녹버" → 녹번)와 초성("ㄹㅁㅇ" → 래미안)으로도 찾음 (hangul-match).
 * 여러 단어면 모두 맞아야 함. 정확히 맞을수록, 거래가 많을수록 위로.
 */
export function searchComplexes(lawdCd: string, query: string, limit = 20): ComplexCandidate[] {
  const words = query.split(/\s+/).filter(Boolean);
  const rows = getDb()
    .select({
      aptSeq: schema.aptTrades.aptSeq,
      aptName: schema.aptTrades.aptName,
      umdName: schema.aptTrades.umdName,
      jibun: schema.aptTrades.jibun,
      buildYear: sql<number | null>`max(${schema.aptTrades.buildYear})`,
      deals: sql<number>`count(*)`,
      lastDeal: sql<string>`max(${schema.aptTrades.dealDate})`,
    })
    .from(schema.aptTrades)
    .where(eq(schema.aptTrades.lawdCd, lawdCd))
    .groupBy(schema.aptTrades.aptSeq, schema.aptTrades.aptName, schema.aptTrades.umdName, schema.aptTrades.jibun)
    .all();
  if (!words.length) return rows.sort((a, b) => b.deals - a.deals).slice(0, limit);
  return rows
    .map((r) => {
      const scores = words.map((w) => hangulMatchScore(r.aptName, w));
      return { r, score: scores.includes(0) ? 0 : Math.min(...scores) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.r.deals - a.r.deals)
    .slice(0, limit)
    .map((x) => x.r);
}

/** 한 단지의 거래 전부 (해제 거래 포함, 오래된 순) */
export function complexTrades(c: {
  lawdCd: string;
  aptSeq: string | null;
  aptName: string;
  umdName: string;
  jibun: string;
}) {
  const t = schema.aptTrades;
  const where = c.aptSeq
    ? and(eq(t.lawdCd, c.lawdCd), eq(t.aptSeq, c.aptSeq))
    : and(eq(t.lawdCd, c.lawdCd), eq(t.aptName, c.aptName), eq(t.umdName, c.umdName), eq(t.jibun, c.jibun));
  return getDb()
    .select({
      dealDate: t.dealDate,
      price: t.price,
      area: t.area,
      floor: t.floor,
      cancelled: t.cancelled,
    })
    .from(t)
    .where(where)
    .orderBy(t.dealDate)
    .all();
}
