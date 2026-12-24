/**
 * 서울 구별 아파트 매매가 변동률 (국토부 실거래가로 자체 계산)
 *
 * 단순히 "이번 달 평균 거래가 vs 지난달"로 비교하면 비싼 단지가 많이 팔린 달에 오른 것처럼 보이므로,
 * 같은 단지·같은 전용면적(㎡ 정수) 묶음끼리만 비교합니다.
 *  1) 묶음마다 두 기간 각각의 거래가 중간값을 구하고 비율(로그)을 냄
 *  2) 비율이 너무 튀는 묶음(±40% 초과, 대부분 특수 거래)은 버림
 *  3) 묶음별 비율을 거래 건수로 가중 평균 → 구 전체 변동률
 * 기간: 최근 3개월(이번 달 제외, 신고 기한 30일 때문) vs 직전 3개월 / 1년 전 같은 3개월,
 *       그리고 지난달 vs 그 전달 (한 달치라 비교 묶음이 적어 더 출렁임)
 * 한국부동산원 공식 지수와는 계산법이 달라 숫자가 다를 수 있습니다.
 */
import { and, eq, gte, lte } from "drizzle-orm";
import { SEOUL_GU } from "../config/regions";
import { getDb, schema } from "../db";
import { areaKey } from "./price";
import { recentMonths, syncRegion, type SyncResult } from "./trades";

/** 변동률 계산에 필요한 기간: 이번 달 + 최근 15개월 */
export const DISTRICT_MONTHS = 16;
const MIN_PAIRS = 8;
const MAX_ABS_LOG = Math.log(1.4);

type Window = { from: string; to: string };

/** YYYYMM → 그 달의 첫날/마지막날 YYYY-MM-DD */
const monthStart = (ym: string) => `${ym.slice(0, 4)}-${ym.slice(4)}-01`;
const monthEnd = (ym: string) => `${ym.slice(0, 4)}-${ym.slice(4)}-31`;

export function windows(now = new Date()) {
  const m = recentMonths(16, now); // m[0] = 이번 달
  const win = (newest: number, oldest: number): Window => ({ from: monthStart(m[oldest]), to: monthEnd(m[newest]) });
  const label = (w: Window) => `${w.from.slice(0, 7)}~${w.to.slice(5, 7)}`;
  const recent = win(1, 3);
  const prev = win(4, 6);
  const yearAgo = win(13, 15);
  const lastMonth = win(1, 1);
  const monthBefore = win(2, 2);
  const month = (w: Window) => w.from.slice(0, 7);
  return {
    recent,
    prev,
    yearAgo,
    lastMonth,
    monthBefore,
    recentLabel: label(recent),
    prevLabel: label(prev),
    yearAgoLabel: label(yearAgo),
    lastMonthLabel: month(lastMonth),
    monthBeforeLabel: month(monthBefore),
  };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
};

type Deal = { group: string; price: number };

function groupMedians(deals: Deal[]) {
  const g = new Map<string, number[]>();
  for (const d of deals) g.set(d.group, [...(g.get(d.group) ?? []), d.price]);
  return new Map([...g].map(([k, v]) => [k, { median: median(v), n: v.length }]));
}

/** 두 기간 묶음별 비교 → 변동률(%)과 비교한 묶음 수 */
export function pairedChange(recent: Deal[], base: Deal[]): { pct: number | null; pairs: number } {
  const a = groupMedians(recent);
  const b = groupMedians(base);
  let sum = 0;
  let weight = 0;
  let pairs = 0;
  for (const [k, ra] of a) {
    const rb = b.get(k);
    if (!rb) continue;
    const lr = Math.log(ra.median / rb.median);
    if (Math.abs(lr) > MAX_ABS_LOG) continue;
    const w = Math.min(ra.n, rb.n);
    sum += lr * w;
    weight += w;
    pairs++;
  }
  if (pairs < MIN_PAIRS) return { pct: null, pairs };
  return { pct: (Math.exp(sum / weight) - 1) * 100, pairs };
}

function dealsIn(lawdCd: string, w: Window): Deal[] {
  const t = schema.aptTrades;
  return getDb()
    .select({ aptSeq: t.aptSeq, aptName: t.aptName, umdName: t.umdName, area: t.area, price: t.price })
    .from(t)
    .where(and(eq(t.lawdCd, lawdCd), eq(t.cancelled, false), gte(t.dealDate, w.from), lte(t.dealDate, w.to)))
    .all()
    .map((r) => ({ group: `${r.aptSeq ?? `${r.aptName}|${r.umdName}`}|${areaKey(r.area)}`, price: r.price }));
}

/** 받아 둔 실거래가로 25개 구 변동률 계산 후 저장 */
export function computeDistrictChanges(now = new Date()) {
  const w = windows(now);
  const db = getDb();
  const rows = SEOUL_GU.map((gu) => {
    const recent = dealsIn(gu.code, w.recent);
    const qoq = pairedChange(recent, dealsIn(gu.code, w.prev));
    const yoy = pairedChange(recent, dealsIn(gu.code, w.yearAgo));
    const mom = pairedChange(dealsIn(gu.code, w.lastMonth), dealsIn(gu.code, w.monthBefore));
    return {
      lawdCd: gu.code,
      name: gu.name.replace("서울 ", ""),
      recentLabel: w.recentLabel,
      mom: mom.pct,
      qoq: qoq.pct,
      yoy: yoy.pct,
      pairsMom: mom.pairs,
      pairsQoq: qoq.pairs,
      pairsYoy: yoy.pairs,
      dealsRecent: recent.length,
      computedAt: now,
    };
  });
  db.transaction((tx) => {
    for (const r of rows) {
      tx.insert(schema.districtChanges)
        .values(r)
        .onConflictDoUpdate({ target: schema.districtChanges.lawdCd, set: r })
        .run();
    }
  });
  return rows;
}

/** 25개 구 실거래가를 필요한 만큼 받고(이미 받은 달은 건너뜀) 변동률 재계산 */
export async function syncSeoulDistricts(onProgress?: (gu: string, i: number) => void): Promise<SyncResult[]> {
  const results: SyncResult[] = [];
  for (const [i, gu] of SEOUL_GU.entries()) {
    onProgress?.(gu.name, i);
    const r = await syncRegion(gu.code, DISTRICT_MONTHS);
    results.push(r);
    if (r.error && /인증키|공공데이터포털 오류|한도/.test(r.error)) break;
  }
  computeDistrictChanges();
  return results;
}
