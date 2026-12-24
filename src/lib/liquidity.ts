/**
 * 환금성 점수 (1~10, 높을수록 팔기 쉬움)
 *
 * 종합 = 평시 40% + 하락장 40% + 꾸준함 20%
 *  B 평시:   최근 12개월 회전율(거래 ÷ 세대수)이 같은 구 전체 회전율의 몇 배인지
 *  A 하락장: 구 가격이 고점 대비 5% 이상 빠졌던 분기들의 회전율이 구 전체의 몇 배인지
 *  C 꾸준함: 최근 10년(데이터·단지 거래 시작 이후) 분기 중 거래가 있었던 비율, 가장 긴 무거래 기간
 *
 * 구 평균과 "배수"로 비교하므로 상승장·거래절벽 같은 시장 전체 분위기는 빠지고 단지 특성만 남음.
 * 배수 → 점수: 1배 = 5.5점, 2배마다 +3점 (2배 8.5점, 0.5배 2.5점), 1~10으로 자름.
 * 하락장이 없던 지역이면 평시·꾸준함만으로 계산, 구 통계가 아직 없으면 예전 방식(절대 회전율)으로 계산.
 * 신고 기한(계약 후 30일) 때문에 최근 한 달은 덜 집계되므로 "한 달 전까지의 12개월"로 셈.
 */

const DAY = 86400_000;
const toTime = (d: string) => new Date(`${d}T00:00:00+09:00`).getTime();
const clamp = (v: number) => Math.min(10, Math.max(1, v));
const pct = (v: number) => `${v.toFixed(1)}%`;
const times = (r: number) => (r >= 10 ? "10배 이상" : `${r.toFixed(r < 1 ? 2 : 1)}배`);

/**
 * 구 평균 대비 배수. 소단지는 우연히 0건일 수 있어 실제·기대 건수에 1씩 더해 완화
 * (기대 0.5건에 0건이면 0배가 아니라 0.67배)
 */
const smoothedRatio = (actual: number, expected: number) => (actual + 1) / (expected + 1);

/** 구 평균 대비 배수 → 점수 */
export const ratioScore = (ratio: number) => (ratio <= 0 ? 1 : clamp(5.5 + 3 * Math.log2(ratio)));

const quarterOf = (date: string) => `${date.slice(0, 4)}-${Math.ceil(Number(date.slice(5, 7)) / 3)}`;
const quarterNum = (q: string) => {
  const [y, n] = q.split("-").map(Number);
  return y * 4 + (n - 1);
};
/** 분기 번호 → 그 분기 첫날 시각 */
const quarterStartTime = (n: number) =>
  toTime(`${Math.floor(n / 4)}-${String((n % 4) * 3 + 1).padStart(2, "0")}-01`);
const qLabel = (q: string) => q.replace("-", " Q");

export type RegionBasis = {
  households: number | null;
  /** 최근 12개월(한 달 전까지) 구 전체 거래 */
  deals12m: number;
  downturnQuarters: string[];
  /** 하락장 분기 동안 구 전체 거래 */
  downturnDeals: number;
  downturnDepth: number | null;
  /** 이 구 실거래 데이터의 첫 달 YYYY-MM-DD */
  dataStart: string | null;
  /** 구 단지 세대수 받은 진행 상황 */
  progress: { fetched: number; listed: number };
};

export type LiquidityPart = { key: "B" | "A" | "C"; label: string; score: number; weight: number; detail: string };

export type Liquidity = {
  score: number | null;
  label: string;
  parts: LiquidityPart[];
  /** 화면에 보여줄 계산 근거 */
  reasons: string[];
  deals12m: number;
  deals3m: number;
  /** 구 통계가 없어 예전 방식으로 계산했는지 */
  legacy: boolean;
};

/** 최근 12개월 기간 (신고 지연 때문에 한 달 전까지) */
export function window12m(today: string) {
  const end = toTime(today) - 30 * DAY;
  const start = end - 365 * DAY;
  const iso = (t: number) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
  return { start, end, from: iso(start + DAY), to: iso(end) };
}

const labelOf = (score: number) => (score >= 8 ? "좋음" : score >= 5 ? "보통" : score >= 3 ? "낮음" : "매우 낮음");

/** 구 통계가 아직 없을 때: 예전 방식 (절대 회전율 구간) */
const LEGACY_STEPS: [number, number][] = [
  [10, 10], [8, 9], [6.5, 8], [5, 7], [4, 6], [3, 5], [2, 4], [1.5, 3], [1, 2], [0, 1],
];

export function computeLiquidity(
  trades: { dealDate: string; cancelled: boolean }[],
  households: number | null,
  today: string,
  region: RegionBasis | null,
): Liquidity {
  const now = toTime(today);
  const w = window12m(today);
  const live = trades.filter((t) => !t.cancelled);
  const times12 = live.map((t) => toTime(t.dealDate));
  const deals12m = times12.filter((t) => t > w.start && t <= w.end).length;
  const deals3m = times12.filter((t) => t > now - 90 * DAY).length;
  const base = { deals12m, deals3m };

  if (!households) {
    return { ...base, score: null, label: "세대수 필요", parts: [], reasons: [], legacy: false };
  }
  const turnover = (deals12m / households) * 100;

  // 구 통계가 아직 없으면 예전 방식
  if (!region?.households || region.deals12m === 0) {
    const s = LEGACY_STEPS.find(([min]) => turnover >= min)![1];
    return {
      ...base,
      score: s,
      label: labelOf(s),
      parts: [],
      reasons: [`연간 회전율 ${pct(turnover)} (${deals12m}건 ÷ ${households.toLocaleString("ko-KR")}세대) → ${s}점`, region?.progress.listed
          ? `구 평균 비교용 세대수를 받는 중이라 간단 계산 (구 단지 ${region.progress.fetched}/${region.progress.listed}개 받음, 매일 아침 이어서 받음)`
          : "구 평균 비교용 데이터를 준비 중이라 간단 계산 (매일 아침 갱신)"],
      legacy: true,
    };
  }

  const parts: LiquidityPart[] = [];

  // B 평시
  const regionTurnover = (region.deals12m / region.households) * 100;
  const rB = smoothedRatio(deals12m, (regionTurnover / 100) * households);
  parts.push({
    key: "B",
    label: "평시",
    weight: 0.4,
    score: ratioScore(rB),
    detail: `최근 1년 회전율 ${pct(turnover)} (${deals12m}건 ÷ ${households.toLocaleString("ko-KR")}세대), 구 평균 ${pct(regionTurnover)}의 ${times(rB)}`,
  });

  // A 하락장
  const dq = new Set(region.downturnQuarters);
  if (dq.size > 0 && region.downturnDeals > 0) {
    const years = dq.size / 4;
    const mine = live.filter((t) => dq.has(quarterOf(t.dealDate))).length;
    const myRate = (mine / households / years) * 100;
    const regionRate = (region.downturnDeals / region.households / years) * 100;
    const rA = smoothedRatio(mine, (regionRate / 100) * households * years);
    const sorted = [...dq].sort((a, b) => quarterNum(a) - quarterNum(b));
    const span = sorted.length > 1 ? `${qLabel(sorted[0])}~${qLabel(sorted.at(-1)!)}` : qLabel(sorted[0]);
    parts.push({
      key: "A",
      label: "하락장",
      weight: 0.4,
      score: ratioScore(rA),
      detail: `하락장 ${dq.size}개 분기(${span}, 구 최대 −${(region.downturnDepth ?? 0).toFixed(1)}%) 연 회전율 ${pct(myRate)}, 구 평균 ${pct(regionRate)}의 ${times(rA)} (${mine}건, 구 평균이면 ${((regionRate / 100) * households * years).toFixed(0)}건)`,
    });
  }

  // C 꾸준함
  const sortedDates = live.map((t) => t.dealDate).sort();
  if (sortedDates.length > 0) {
    const lastFullQ = quarterNum(quarterOf(new Date(now + 9 * 3600_000).toISOString().slice(0, 10))) - 1;
    const tenYearsAgo = lastFullQ - 39;
    const dataStartQ = region.dataStart ? quarterNum(quarterOf(region.dataStart)) : tenYearsAgo;
    const firstDealQ = quarterNum(quarterOf(sortedDates[0]));
    const startQ = Math.max(tenYearsAgo, dataStartQ, firstDealQ);
    const withDeals = new Set(sortedDates.map((d) => quarterNum(quarterOf(d))));
    let covered = 0;
    for (let q = startQ; q <= lastFullQ; q++) if (withDeals.has(q)) covered++;
    const total = Math.max(1, lastFullQ - startQ + 1);
    const coverage = covered / total;
    // 가장 긴 무거래 기간 (개월): 거래 사이 간격 + 마지막 거래 이후 (신고 지연 한 달 제외)
    const ts = sortedDates.map(toTime).filter((t) => t >= quarterStartTime(startQ));
    let gap = 0;
    for (let i = 1; i < ts.length; i++) gap = Math.max(gap, ts[i] - ts[i - 1]);
    if (ts.length) gap = Math.max(gap, now - 30 * DAY - ts.at(-1)!);
    const gapMonths = Math.round(gap / (30.4 * DAY));
    const score = clamp(coverage * 10 - Math.max(0, gapMonths - 6) / 6);
    parts.push({
      key: "C",
      label: "꾸준함",
      weight: 0.2,
      score,
      detail: `${total}개 분기 중 ${covered}개 분기에 거래 (${Math.round(coverage * 100)}%), 가장 긴 무거래 ${gapMonths}개월`,
    });
  }

  const wsum = parts.reduce((a, p) => a + p.weight, 0);
  const score = Math.round(clamp(parts.reduce((a, p) => a + p.score * p.weight, 0) / wsum));
  const reasons = parts.map((p) => `${p.label} ${p.score.toFixed(1)}점 (${Math.round((p.weight / wsum) * 100)}%): ${p.detail}`);
  if (!parts.some((p) => p.key === "A")) reasons.push("최근 10년 동안 이 구에 5% 이상 하락장이 없어 평시·꾸준함으로만 계산");
  return { ...base, score, label: labelOf(score), parts, reasons, legacy: false };
}

/** 한국 시간 기준 오늘 YYYY-MM-DD */
export const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
