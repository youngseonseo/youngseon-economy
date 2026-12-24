/**
 * 시군구 전체 통계: 환금성을 "구 평균과 비교"하기 위한 기준값
 *  - 세대수 합계: K-apt 가입 단지들의 세대수를 더함 (구당 150~300번 호출, 30일에 한 번)
 *  - 하락장 구간: 구 전체 분기별 가격 지수(같은 단지·같은 면적 비교로 이어 붙임)가
 *    직전 고점보다 5% 이상 빠진 구간의 분기들
 */
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { getDb, schema } from "../db";
import { pairedChange } from "./district";
import { fetchBasis, listSigunguComplexes } from "./kapt";
import { type RegionBasis, window12m } from "./liquidity";
import { areaKey } from "./price";

const HOUSEHOLDS_REFRESH_MS = 30 * 86400_000;
const DOWNTURN_MIN_DEPTH = 0.05;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "2022-3" 처럼 연-분기 */
export const quarterOf = (date: string) => `${date.slice(0, 4)}-${Math.ceil(Number(date.slice(5, 7)) / 3)}`;

/** 분기 → 그 분기 첫날·마지막날 */
export function quarterRange(q: string): { from: string; to: string } {
  const [y, n] = q.split("-").map(Number);
  const m1 = (n - 1) * 3 + 1;
  return { from: `${y}-${String(m1).padStart(2, "0")}-01`, to: `${y}-${String(m1 + 2).padStart(2, "0")}-31` };
}

const KAPT_GAP_MS = 1000;
const COVERAGE_MIN = 0.9;

export type HouseholdsProgress = { listed: number; fetched: number; households: number; complexes: number; done: boolean };

/** 구 K-apt 단지 목록을 캐시에 넣고(30일마다), 세대수를 아직 안 받은 단지를 초당 1건씩 이어 받음 */
export async function fetchRegionHouseholds(lawdCd: string): Promise<HouseholdsProgress> {
  const db = getDb();
  const t = schema.kaptComplexes;
  const cached = db.select().from(t).where(eq(t.lawdCd, lawdCd)).all();
  if (cached.length === 0 || Date.now() - Math.min(...cached.map((c) => c.listedAt.getTime())) > HOUSEHOLDS_REFRESH_MS) {
    let list: Awaited<ReturnType<typeof listSigunguComplexes>> = [];
    try {
      list = await listSigunguComplexes(lawdCd);
    } catch (e) {
      // 목록 API가 막혀도 받아 둔 캐시로 계속 (없으면 다음 갱신 때 다시)
      console.warn(`[region] ${lawdCd} K-apt 단지 목록 실패: ${e instanceof Error ? e.message : e}`);
    }
    const now = new Date();
    db.transaction((tx) => {
      for (const c of list) {
        tx.insert(t)
          .values({ kaptCode: c.kaptCode, lawdCd, kaptName: c.kaptName, listedAt: now })
          .onConflictDoUpdate({ target: t.kaptCode, set: { kaptName: c.kaptName, listedAt: now } })
          .run();
      }
    });
  }
  const rows = db.select().from(t).where(eq(t.lawdCd, lawdCd)).all();
  const todo = rows.filter((r) => !r.fetchedAt || Date.now() - r.fetchedAt.getTime() > HOUSEHOLDS_REFRESH_MS);
  for (const r of todo) {
    try {
      const b = await fetchBasis(r.kaptCode);
      db.update(t).set({ households: b?.households ?? null, fetchedAt: new Date() }).where(eq(t.kaptCode, r.kaptCode)).run();
    } catch (e) {
      // 게이트웨이가 연속 호출을 막으면 여기서 멈추고 다음 갱신 때 이어서
      console.warn(`[region] ${lawdCd} 세대수 받기 중단 (${e instanceof Error ? e.message : e}), 다음에 이어서 받음`);
      break;
    }
    await sleep(KAPT_GAP_MS);
  }
  return householdsProgress(lawdCd);
}

/** 캐시 기준 진행 상황과 합계 */
export function householdsProgress(lawdCd: string): HouseholdsProgress {
  const rows = getDb().select().from(schema.kaptComplexes).where(eq(schema.kaptComplexes.lawdCd, lawdCd)).all();
  const fetched = rows.filter((r) => r.fetchedAt).length;
  const withHh = rows.filter((r) => r.households);
  return {
    listed: rows.length,
    fetched,
    households: withHh.reduce((a, r) => a + (r.households ?? 0), 0),
    complexes: withHh.length,
    done: rows.length > 0 && fetched / rows.length >= COVERAGE_MIN,
  };
}

/** 구 전체 분기별 가격 지수 (첫 분기 = 100). 비교할 거래가 적은 분기는 직전 값 유지 */
export function quarterlyIndex(lawdCd: string): { quarter: string; index: number }[] {
  const t = schema.aptTrades;
  const rows = getDb()
    .select({ aptSeq: t.aptSeq, aptName: t.aptName, umdName: t.umdName, area: t.area, price: t.price, dealDate: t.dealDate })
    .from(t)
    .where(and(eq(t.lawdCd, lawdCd), eq(t.cancelled, false)))
    .all();
  const byQ = new Map<string, { group: string; price: number }[]>();
  for (const r of rows) {
    const q = quarterOf(r.dealDate);
    const list = byQ.get(q) ?? [];
    list.push({ group: `${r.aptSeq ?? `${r.aptName}|${r.umdName}`}|${areaKey(r.area)}`, price: r.price });
    byQ.set(q, list);
  }
  const quarters = [...byQ.keys()].sort((a, b) => {
    const [ay, aq] = a.split("-").map(Number);
    const [by, bq] = b.split("-").map(Number);
    return ay - by || aq - bq;
  });
  const out: { quarter: string; index: number }[] = [];
  let index = 100;
  quarters.forEach((q, i) => {
    if (i > 0) {
      const { pct } = pairedChange(byQ.get(q)!, byQ.get(quarters[i - 1])!);
      if (pct !== null) index *= 1 + pct / 100;
    }
    out.push({ quarter: q, index });
  });
  return out;
}

/** 고점 대비 5% 이상 빠진 하락 구간들의 분기 (고점 다음 분기 ~ 바닥 분기) */
export function detectDownturns(series: { quarter: string; index: number }[]): { quarters: string[]; depth: number | null } {
  const quarters: string[] = [];
  let maxDepth = 0;
  let peak = 0;
  let i = 0;
  while (i < series.length) {
    if (series[i].index >= series[peak].index) {
      peak = i;
      i++;
      continue;
    }
    // 고점 이후 다시 고점을 넘을 때까지가 한 번의 하락 에피소드
    let trough = i;
    let j = i;
    while (j < series.length && series[j].index < series[peak].index) {
      if (series[j].index < series[trough].index) trough = j;
      j++;
    }
    const depth = 1 - series[trough].index / series[peak].index;
    if (depth >= DOWNTURN_MIN_DEPTH) {
      for (let k = peak + 1; k <= trough; k++) quarters.push(series[k].quarter);
      maxDepth = Math.max(maxDepth, depth);
    }
    peak = j < series.length ? j : peak;
    i = j;
  }
  return { quarters, depth: quarters.length ? maxDepth * 100 : null };
}

/** 한 구의 통계 갱신. 세대수 합계는 30일 지났거나 없을 때만 다시 받음 */
export async function updateRegionStats(lawdCd: string, opts: { forceHouseholds?: boolean } = {}) {
  const db = getDb();
  const prev = db.select().from(schema.regionStats).where(eq(schema.regionStats.lawdCd, lawdCd)).get();
  let { households, complexes, householdsFetchedAt } = prev ?? { households: null, complexes: null, householdsFetchedAt: null };
  const needs = opts.forceHouseholds || !households || !householdsFetchedAt || Date.now() - householdsFetchedAt.getTime() > HOUSEHOLDS_REFRESH_MS;
  const progress = needs ? await fetchRegionHouseholds(lawdCd) : householdsProgress(lawdCd);
  // 90% 이상 받았을 때만 합계를 씀 (덜 받은 합계는 구 평균을 부풀림)
  if (needs && progress.done) {
    households = progress.households;
    complexes = progress.complexes;
    householdsFetchedAt = new Date();
  }
  const series = quarterlyIndex(lawdCd);
  const down = detectDownturns(series);
  const row = {
    lawdCd,
    households,
    complexes,
    householdsFetchedAt,
    downturnQuarters: JSON.stringify(down.quarters),
    downturnDepth: down.depth,
    quartersCovered: series.length,
    computedAt: new Date(),
  };
  db.insert(schema.regionStats).values(row).onConflictDoUpdate({ target: schema.regionStats.lawdCd, set: row }).run();
  return { ...row, series, progress };
}

/** 환금성 계산에 넘길 구 기준값 (오늘 기준 12개월 창, 하락장 분기 거래 수) */
export function regionBasis(lawdCd: string, today: string): RegionBasis | null {
  const stats = getDb().select().from(schema.regionStats).where(eq(schema.regionStats.lawdCd, lawdCd)).get();
  if (!stats) return null;
  const w = window12m(today);
  const quarters = JSON.parse(stats.downturnQuarters) as string[];
  const [first] = getDb()
    .select({ ym: sql<string | null>`min(${schema.tradeMonths.dealYmd})` })
    .from(schema.tradeMonths)
    .where(eq(schema.tradeMonths.lawdCd, lawdCd))
    .all();
  return {
    households: stats.households,
    deals12m: regionDealCount(lawdCd, w.from, w.to),
    downturnQuarters: quarters,
    downturnDeals: quarters.reduce((a, q) => {
      const r = quarterRange(q);
      return a + regionDealCount(lawdCd, r.from, r.to);
    }, 0),
    downturnDepth: stats.downturnDepth,
    dataStart: first?.ym ? `${first.ym.slice(0, 4)}-${first.ym.slice(4)}-01` : null,
    progress: (({ fetched, listed }) => ({ fetched, listed }))(householdsProgress(lawdCd)),
  };
}

/** 구 전체 거래 건수 (해제 제외) */
export function regionDealCount(lawdCd: string, from: string, to: string): number {
  const t = schema.aptTrades;
  const [r] = getDb()
    .select({ n: sql<number>`count(*)` })
    .from(t)
    .where(and(eq(t.lawdCd, lawdCd), eq(t.cancelled, false), gte(t.dealDate, from), lte(t.dealDate, to)))
    .all();
  return r?.n ?? 0;
}
