import "server-only";
import { asc } from "drizzle-orm";
import { connection } from "next/server";
import { getDb, schema } from "../db";
import { kstToday, type RegionBasis } from "./liquidity";
import { computeSignals, getMarketViews } from "./market";
import { summarizeMarket } from "./market-summary";
import { areaKey } from "./price";
import { regionBasis } from "./region-stats";
import { complexTrades, HISTORY_MONTHS, isSyncing, monthsLoaded } from "./trades";

export const hasServiceKey = () => Boolean(process.env.DATA_GO_KR_SERVICE_KEY?.trim());

export type TradePoint = { dealDate: string; price: number; area: number; floor: number | null; cancelled: boolean };

export type MyComplexView = {
  id: number;
  aptName: string;
  umdName: string;
  regionName: string;
  lawdCd: string;
  listingUrl: string | null;
  households: number | null;
  householdsSource: string | null;
  /** 환금성 계산용 구 기준값 (아직 없으면 null) */
  region: RegionBasis | null;
  trades: TradePoint[];
  /** 거래 많은 순 전용면적 묶음 */
  areas: { key: number; count: number }[];
  monthsLoaded: number;
  historyMonths: number;
  syncing: boolean;
};

export async function getMyComplexes(): Promise<MyComplexView[]> {
  await connection();
  const rows = getDb().select().from(schema.myComplexes).orderBy(asc(schema.myComplexes.createdAt)).all();
  const today = kstToday();
  const regions = new Map<string, RegionBasis | null>();
  for (const code of new Set(rows.map((r) => r.lawdCd))) regions.set(code, regionBasis(code, today));
  return rows.map((c) => {
    const trades = complexTrades(c);
    const counts = new Map<number, number>();
    for (const t of trades) if (!t.cancelled) counts.set(areaKey(t.area), (counts.get(areaKey(t.area)) ?? 0) + 1);
    return {
      id: c.id,
      aptName: c.aptName,
      umdName: c.umdName,
      regionName: c.regionName,
      lawdCd: c.lawdCd,
      listingUrl: c.listingUrl,
      households: c.households,
      region: regions.get(c.lawdCd) ?? null,
      householdsSource: c.householdsSource,
      trades,
      areas: [...counts].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count),
      monthsLoaded: monthsLoaded(c.lawdCd),
      historyMonths: HISTORY_MONTHS,
      syncing: isSyncing(c.lawdCd),
    };
  });
}

export async function getDistrictChanges() {
  await connection();
  return getDb().select().from(schema.districtChanges).all();
}

export async function getKeyStatus() {
  await connection();
  return hasServiceKey();
}

/** 홈 "시장 지표": 지표 값 + 경기 신호 */
export async function getMarket() {
  await connection();
  const views = getMarketViews(kstToday());
  const signals = computeSignals(views);
  return { views, signals, summary: summarizeMarket(views, signals) };
}
