/**
 * 환금성 점수 (1~10, 높을수록 팔기 쉬움)
 *
 * 기준: 연간 회전율 = 최근 12개월 매매 건수 ÷ 세대수
 *  - 신고 기한(계약 후 30일) 때문에 막 끝난 한 달은 덜 집계되므로, 한 달 전까지의 12개월로 셈
 *  - 회전율 구간별 기본 점수 + 단지 규모 보정(1,000세대 이상 +1, 300세대 미만 -1)
 *    + 최근 3개월 거래가 하나도 없으면 -1
 *
 * 회전율 구간은 수도권 아파트에서 흔한 연 2~8% 범위를 4~8점에 놓도록 정한 경험치이고,
 * 정답이 있는 공식이 아니라 단지끼리 비교하기 위한 지표입니다.
 */
const TURNOVER_STEPS: [number, number][] = [
  // [회전율 % 이상, 점수]
  [10, 10],
  [8, 9],
  [6.5, 8],
  [5, 7],
  [4, 6],
  [3, 5],
  [2, 4],
  [1.5, 3],
  [1, 2],
  [0, 1],
];

const DAY = 86400_000;
const toTime = (d: string) => new Date(`${d}T00:00:00+09:00`).getTime();

export type Liquidity = {
  score: number | null;
  /** 연간 회전율 (%) */
  turnover: number | null;
  /** 최근 12개월(한 달 전까지) 매매 건수, 해제 제외 */
  deals12m: number;
  /** 최근 3개월 매매 건수 */
  deals3m: number;
  label: string;
  reasons: string[];
};

export function computeLiquidity(
  trades: { dealDate: string; cancelled: boolean }[],
  households: number | null,
  today: string,
): Liquidity {
  const now = toTime(today);
  const end = now - 30 * DAY;
  const start = end - 365 * DAY;
  const live = trades.filter((t) => !t.cancelled).map((t) => toTime(t.dealDate));
  const deals12m = live.filter((t) => t > start && t <= end).length;
  const deals3m = live.filter((t) => t > now - 90 * DAY).length;

  if (!households) {
    return { score: null, turnover: null, deals12m, deals3m, label: "세대수 필요", reasons: [] };
  }
  const turnover = (deals12m / households) * 100;
  let score = TURNOVER_STEPS.find(([min]) => turnover >= min)![1];
  const reasons = [`연간 회전율 ${turnover.toFixed(1)}% (${deals12m}건 ÷ ${households.toLocaleString("ko-KR")}세대) → ${score}점`];
  if (households >= 1000) {
    score += 1;
    reasons.push("1,000세대 이상 대단지 +1");
  } else if (households < 300) {
    score -= 1;
    reasons.push("300세대 미만 소단지 -1");
  }
  if (deals3m === 0) {
    score -= 1;
    reasons.push("최근 3개월 거래 없음 -1");
  }
  score = Math.min(10, Math.max(1, score));
  const label = score >= 8 ? "좋음" : score >= 5 ? "보통" : score >= 3 ? "낮음" : "매우 낮음";
  return { score, turnover, deals12m, deals3m, label, reasons };
}

/** 한국 시간 기준 오늘 YYYY-MM-DD */
export const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
