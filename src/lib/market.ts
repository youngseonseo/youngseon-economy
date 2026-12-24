/**
 * 시장 지표: ECOS·FRED 에서 받아 market_points 에 저장하고, 화면용 값과 경기 신호를 계산
 * 둘 다 전일 종가 기준 (실시간 아님). 키가 없는 쪽은 건너뜀
 */
import { and, asc, eq, gte, max, min } from "drizzle-orm";
import { INDICATORS, type Indicator } from "../config/indicators";
import { formatEokSigned } from "../components/market/format";
import { getDb, schema } from "../db";

const TIMEOUT_MS = 20_000;
const DAY = 86400_000;
/** 처음 받을 때 기간 (1년 그래프 + 1년 전 대비를 위해 2년) */
const INITIAL_DAYS = 2 * 366;
const INITIAL_MONTHS = 40;
/** 이미 받은 지표는 마지막 날짜보다 조금 앞부터 다시 받음 (수정치 반영) */
const OVERLAP_DAYS = 14;

const iso = (t: number) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);

export class MarketError extends Error {}

export const hasEcosKey = () => Boolean(process.env.ECOS_API_KEY?.trim());
export const hasFredKey = () => Boolean(process.env.FRED_API_KEY?.trim());

type Point = { date: string; value: number };

/** ECOS 통계 조회. 날짜는 D: YYYYMMDD, M: YYYYMM */
export async function fetchEcos(src: { stat: string; cycle: "D" | "M"; item: string }, from: string): Promise<Point[]> {
  const key = process.env.ECOS_API_KEY!.trim();
  const now = iso(Date.now());
  const fmt = (d: string) => (src.cycle === "D" ? d.replaceAll("-", "") : d.slice(0, 7).replace("-", ""));
  const url = `https://ecos.bok.or.kr/api/StatisticSearch/${encodeURIComponent(key)}/json/kr/1/10000/${src.stat}/${src.cycle}/${fmt(from)}/${fmt(now)}/${src.item}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const data = (await res.json()) as {
    StatisticSearch?: { row?: { TIME: string; DATA_VALUE: string }[] };
    RESULT?: { CODE: string; MESSAGE: string };
  };
  if (data.RESULT) {
    if (data.RESULT.CODE === "INFO-200") return []; // 해당 기간 데이터 없음
    throw new MarketError(`ECOS ${data.RESULT.CODE}: ${data.RESULT.MESSAGE}`);
  }
  return (data.StatisticSearch?.row ?? []).flatMap((r) => {
    const value = Number(r.DATA_VALUE?.replaceAll(",", ""));
    if (!r.DATA_VALUE || !Number.isFinite(value)) return [];
    const t = r.TIME;
    const date = t.length === 8 ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : `${t.slice(0, 4)}-${t.slice(4, 6)}-01`;
    return [{ date, value }];
  });
}

/** FRED 관측값. 빈 값은 "." */
export async function fetchFred(series: string, from: string): Promise<Point[]> {
  const params = new URLSearchParams({
    series_id: series,
    api_key: process.env.FRED_API_KEY!.trim(),
    file_type: "json",
    observation_start: from,
  });
  const res = await fetch(`https://api.stlouisfed.org/fred/series/observations?${params}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = (await res.json()) as { observations?: { date: string; value: string }[]; error_message?: string };
  if (!res.ok || data.error_message) throw new MarketError(`FRED ${res.status}: ${data.error_message ?? "응답 오류"}`);
  return (data.observations ?? []).flatMap((o) => {
    const value = Number(o.value);
    return o.value === "." || !Number.isFinite(value) ? [] : [{ date: o.date, value }];
  });
}

/** 받을 시작일: 처음이거나 앞쪽 기간이 비어 있으면 전체(2년), 아니면 마지막 날짜 조금 앞부터 */
function startDate(ind: Indicator): string {
  const [row] = getDb()
    .select({ first: min(schema.marketPoints.date), last: max(schema.marketPoints.date) })
    .from(schema.marketPoints)
    .where(eq(schema.marketPoints.indicator, ind.id))
    .all();
  const monthly = ind.source.kind === "ecos" && ind.source.cycle === "M";
  const initial = iso(Date.now() - (monthly ? INITIAL_MONTHS * 31 : INITIAL_DAYS) * DAY);
  const backfilled = row?.first && row.first <= iso(new Date(`${initial}T00:00:00+09:00`).getTime() + 45 * DAY);
  if (!row?.last || !backfilled) return initial;
  return iso(new Date(`${row.last}T00:00:00+09:00`).getTime() - OVERLAP_DAYS * DAY);
}

function save(id: string, points: Point[], error: string | null) {
  const db = getDb();
  db.transaction((tx) => {
    for (const p of points) {
      tx.insert(schema.marketPoints)
        .values({ indicator: id, ...p })
        .onConflictDoUpdate({ target: [schema.marketPoints.indicator, schema.marketPoints.date], set: { value: p.value } })
        .run();
    }
    const row = { indicator: id, syncedAt: new Date(), error };
    tx.insert(schema.marketSync).values(row).onConflictDoUpdate({ target: schema.marketSync.indicator, set: row }).run();
  });
}

export type MarketSyncResult = { id: string; points: number; error?: string; skipped?: string };

/** 모든 지표 갱신. 키가 없는 출처는 건너뜀 */
export async function syncMarket(): Promise<MarketSyncResult[]> {
  const out: MarketSyncResult[] = [];
  for (const ind of INDICATORS) {
    const src = ind.source;
    if (src.kind === "diff") continue; // 화면에서 계산
    if (src.kind === "ecos" && !hasEcosKey()) {
      out.push({ id: ind.id, points: 0, skipped: "ECOS_API_KEY 없음" });
      continue;
    }
    if (src.kind === "fred" && !hasFredKey()) {
      out.push({ id: ind.id, points: 0, skipped: "FRED_API_KEY 없음" });
      continue;
    }
    try {
      const from = startDate(ind);
      const points = src.kind === "ecos" ? await fetchEcos(src, from) : await fetchFred(src.series, from);
      save(ind.id, points, null);
      out.push({ id: ind.id, points: points.length });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      save(ind.id, [], msg);
      out.push({ id: ind.id, points: 0, error: msg });
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return out;
}

/** 마지막 갱신이 이보다 오래됐으면 서버 시작 때 한 번 받음 */
export function marketStale(hours = 20): boolean {
  const [row] = getDb().select({ last: max(schema.marketSync.syncedAt) }).from(schema.marketSync).all();
  return !row?.last || Date.now() - new Date(row.last).getTime() > hours * 3600_000;
}

// ── 화면용 계산 ─────────────────────────────────────────

export type IndicatorView = {
  id: string;
  name: string;
  group: Indicator["group"];
  hint: string;
  display: Indicator["display"];
  unit?: string;
  /** 화면에 보이는 값 (yoy 는 증가율 %, sum20 은 20일 합계) */
  value: number | null;
  date: string | null;
  /** 직전 관측 대비. index/yoy 는 %, rate 는 %p, sum20 은 억원 차이 */
  change: number | null;
  /** 1년 전 대비 (같은 단위 규칙) */
  change1y: number | null;
  /** 최근 1년 그래프 */
  spark: Point[];
  monthly: boolean;
  error: string | null;
  missingKey: "ECOS" | "FRED" | null;
};

function loadPoints(id: string, since: string): Point[] {
  return getDb()
    .select({ date: schema.marketPoints.date, value: schema.marketPoints.value })
    .from(schema.marketPoints)
    .where(and(eq(schema.marketPoints.indicator, id), gte(schema.marketPoints.date, since)))
    .orderBy(asc(schema.marketPoints.date))
    .all();
}

/** date 이전(포함) 가장 가까운 값 */
function valueOnOrBefore(points: Point[], date: string): Point | null {
  let found: Point | null = null;
  for (const p of points) {
    if (p.date > date) break;
    found = p;
  }
  return found;
}

const shiftYear = (date: string, years: number) => `${Number(date.slice(0, 4)) + years}${date.slice(4)}`;

/** 지표 정의에 맞게 변환한 시계열 (yoy: 1년 전 대비 %, sum20: 20개 합, diff: 두 지표 차) */
function transformed(ind: Indicator, raw: Map<string, Point[]>): Point[] {
  const src = ind.source;
  if (src.kind === "diff") {
    const b = new Map((raw.get(src.b) ?? []).map((p) => [p.date, p.value]));
    return (raw.get(src.a) ?? []).flatMap((p) => (b.has(p.date) ? [{ date: p.date, value: p.value - b.get(p.date)! }] : []));
  }
  const pts = raw.get(ind.id) ?? [];
  if (ind.display === "yoy") {
    return pts.flatMap((p) => {
      const prev = pts.find((q) => q.date === shiftYear(p.date, -1));
      return prev ? [{ date: p.date, value: (p.value / prev.value - 1) * 100 }] : [];
    });
  }
  if (ind.display === "sum20") {
    return pts.slice(19).map((p, i) => ({ date: p.date, value: pts.slice(i, i + 20).reduce((a, q) => a + q.value, 0) }));
  }
  return pts;
}

function changeOf(display: Indicator["display"], now: number, before: number): number {
  if (display === "index") return (now / before - 1) * 100;
  return now - before; // rate·yoy: %p, sum20: 억원
}

export function getMarketViews(today: string): IndicatorView[] {
  // 월간 1년 증가율(yoy)의 1년 전 값까지 필요해서 월간 받는 기간 전체를 읽음 (일간은 저장된 2년치뿐)
  const since = iso(new Date(`${today}T00:00:00+09:00`).getTime() - INITIAL_MONTHS * 31 * DAY);
  const raw = new Map(INDICATORS.map((i) => [i.id, loadPoints(i.id, since)]));
  const syncs = new Map(getDb().select().from(schema.marketSync).all().map((s) => [s.indicator, s]));

  return INDICATORS.map((ind) => {
    const series = transformed(ind, raw);
    const last = series.at(-1) ?? null;
    const prev = series.at(-2) ?? null;
    const yearAgo = last ? valueOnOrBefore(series, shiftYear(last.date, -1)) : null;
    const src = ind.source;
    const monthly = src.kind === "ecos" && src.cycle === "M";
    const sourceKind = src.kind === "diff" ? INDICATORS.find((i) => i.id === src.a)!.source.kind : src.kind;
    const missingKey = sourceKind === "ecos" && !hasEcosKey() ? "ECOS" : sourceKind === "fred" && !hasFredKey() ? "FRED" : null;
    return {
      id: ind.id,
      name: ind.name,
      group: ind.group,
      hint: ind.hint,
      display: ind.display,
      unit: ind.unit,
      value: last?.value ?? null,
      date: last?.date ?? null,
      change: last && prev ? changeOf(ind.display, last.value, prev.value) : null,
      change1y: last && yearAgo && ind.display !== "sum20" ? changeOf(ind.display, last.value, yearAgo.value) : null,
      spark: last ? series.filter((p) => p.date > shiftYear(last.date, -1)) : [],
      monthly,
      error: src.kind === "diff" ? null : (syncs.get(ind.id)?.error ?? null),
      missingKey,
    };
  });
}

// ── 경기 신호 ───────────────────────────────────────────

export type SignalLevel = "ok" | "watch" | "warn";
export type Signal = { id: string; name: string; level: SignalLevel; text: string };

/** 시계열 마지막 날짜에서 days 일 전(이전 가장 가까운) 값 */
function ago(spark: Point[], days: number): number | null {
  const last = spark.at(-1);
  if (!last) return null;
  return valueOnOrBefore(spark, iso(new Date(`${last.date}T00:00:00+09:00`).getTime() - days * DAY))?.value ?? null;
}

const pp = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%p`;

/**
 * 참고 기준(경험칙)으로 정상·주의·경고를 판정. 예측이 아니라 "지금 어떤 상태인지" 요약
 */
export function computeSignals(views: IndicatorView[]): Signal[] {
  const v = new Map(views.map((x) => [x.id, x]));
  const out: Signal[] = [];
  const add = (id: string, fn: (x: IndicatorView & { value: number }) => Omit<Signal, "id" | "name">) => {
    const x = v.get(id);
    if (x && x.value !== null) out.push({ id, name: x.name, ...fn(x as IndicatorView & { value: number }) });
  };

  add("t10y2y", ({ value }) =>
    value < 0
      ? { level: "warn", text: `역전 ${pp(value)}. 과거 미국 경기침체 전에 자주 나타난 신호` }
      : value < 0.25
        ? { level: "watch", text: `거의 평평 ${pp(value)}. 역전에 가까움` }
        : { level: "ok", text: `정상 ${pp(value)}. 장기 금리가 단기보다 높음` },
  );
  add("vix", ({ value }) =>
    value >= 30
      ? { level: "warn", text: `${value.toFixed(1)}. 시장이 공포 국면 (30 이상)` }
      : value >= 20
        ? { level: "watch", text: `${value.toFixed(1)}. 불안이 커지는 중 (20 이상)` }
        : { level: "ok", text: `${value.toFixed(1)}. 평온 (20 미만)` },
  );
  add("hy", ({ value, spark }) => {
    const base = ago(spark, 91);
    const rise3m = base === null ? 0 : value - base;
    if (value >= 6) return { level: "warn", text: `${value.toFixed(2)}%. 위험 기업 자금 조달이 어려운 수준 (6% 이상)` };
    if (value >= 4.5 || rise3m >= 1.5)
      return { level: "watch", text: `${value.toFixed(2)}%${rise3m >= 1.5 ? `, 3개월 새 ${pp(rise3m)} 급등` : ". 평소보다 높음 (4.5% 이상)"}` };
    return { level: "ok", text: `${value.toFixed(2)}%. 자금 사정 원활` };
  });
  add("krCredit", ({ value }) =>
    value >= 1.2
      ? { level: "warn", text: `${value.toFixed(2)}%p. 기업 자금 경색 수준 (2022년 레고랜드 사태 때 수준)` }
      : value >= 0.9
        ? { level: "watch", text: `${value.toFixed(2)}%p. 회사채 금리 부담이 커지는 중` }
        : { level: "ok", text: `${value.toFixed(2)}%p. 기업 자금 사정 무난` },
  );
  add("cli", ({ value, spark }) => {
    let falls = 0;
    for (let i = spark.length - 1; i > 0 && spark[i].value < spark[i - 1].value; i--) falls++;
    const where = value >= 100 ? "100 위" : "100 아래";
    if (falls >= 6) return { level: "warn", text: `${value.toFixed(1)} (${where}), ${falls}개월 연속 하락. 경기 둔화 신호` };
    if (falls >= 3) return { level: "watch", text: `${value.toFixed(1)} (${where}), ${falls}개월 연속 하락` };
    return { level: "ok", text: `${value.toFixed(1)} (${where})${falls === 0 ? ", 최근 상승" : `, ${falls}개월 하락`}` };
  });
  add("usdkrw", ({ value, spark }) => {
    const base = ago(spark, 91);
    const ch = base ? (value / base - 1) * 100 : 0;
    const t = `${Math.round(value).toLocaleString("ko-KR")}원, 3개월 ${ch >= 0 ? "+" : ""}${ch.toFixed(1)}%`;
    return ch >= 5
      ? { level: "warn", text: `${t}. 원화 급약세, 자금 이탈 우려` }
      : ch >= 3
        ? { level: "watch", text: `${t}. 원화 약세` }
        : { level: "ok", text: `${t}` };
  });
  add("foreignKospi", ({ value }) => {
    const t = `20거래일 ${formatEokSigned(value)}`;
    return value <= -30000
      ? { level: "warn", text: `${t}. 외국인 대규모 순매도` }
      : value < 0
        ? { level: "watch", text: `${t}. 외국인 순매도` }
        : { level: "ok", text: `${t}. 외국인 순매수` };
  });
  return out;
}
