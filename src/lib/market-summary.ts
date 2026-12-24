/**
 * 시장 지표를 쉬운 말로 요약 (AI 없이 규칙으로). 지금 "어떤 상태인지"만 설명하고 투자 판단은 하지 않음
 */
import type { IndicatorView, Signal } from "./market";

export type SummaryLine = { topic: string; text: string };
export type MarketSummary = { headline: string; lines: SummaryLine[] };

type Point = { date: string; value: number };
const DAY = 86400_000;
const t = (d: string) => new Date(`${d}T00:00:00+09:00`).getTime();

/** 마지막 날짜에서 days 일 전 값 대비 변화율(%) */
function pctOver(spark: Point[], days: number): number | null {
  const last = spark.at(-1);
  if (!last) return null;
  const target = t(last.date) - days * DAY;
  const base = [...spark].reverse().find((p) => t(p.date) <= target);
  return base ? (last.value / base.value - 1) * 100 : null;
}

/** 마지막 날짜에서 days 일 전 값과의 차이 */
function diffOver(spark: Point[], days: number): number | null {
  const last = spark.at(-1);
  if (!last) return null;
  const target = t(last.date) - days * DAY;
  const base = [...spark].reverse().find((p) => t(p.date) <= target);
  return base ? last.value - base.value : null;
}

const signed = (v: number, digits = 1) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(digits)}`;
const month = (d: string) => `${Number(d.slice(5, 7))}월`;
const fmtNum = (v: number) => Math.round(v).toLocaleString("ko-KR");

/** 은/는: 한글은 받침으로, 숫자로 끝나는 이름은 읽는 소리로 (S&P 500 = 오백 → 은) */
function topic(name: string): string {
  const last = name.at(-1)!;
  const code = last.charCodeAt(0) - 0xac00;
  if (code >= 0 && code < 11172) return `${name}${code % 28 ? "은" : "는"}`;
  if (/\d/.test(last)) {
    if (/[1-9]0+$/.test(name)) return `${name}은`; // 10·500·1000 → 십·백·천 (받침 있음)
    return `${name}${"0136781".includes(last) ? "은" : "는"}`; // 영·일·삼·육·칠·팔 / 이·사·오·구
  }
  return `${name}는`;
}

/**
 * 주가지수 설명 (짧은 문장 1~2개)
 * 예: "코스피는 1년 전보다 27% 올랐지만, 6월 고점(9,115)보다는 43% 낮습니다. 최근 한 달은 11% 반등했습니다."
 */
function stockSentence(v: IndicatorView): string | null {
  if (v.value === null || v.spark.length < 20) return null;
  const peak = v.spark.reduce((a, p) => (p.value > a.value ? p : a));
  const fromPeak = (v.value / peak.value - 1) * 100;
  const m1 = pctOver(v.spark, 30);
  const y = v.change1y;
  const peakText = `${month(peak.date)} 고점(${fmtNum(peak.value)})`;
  const low = fromPeak <= -10;
  const near = fromPeak > -3;

  let first: string | null = null;
  if (y !== null) {
    const ys = `1년 전보다 ${Math.abs(y).toFixed(0)}%`;
    if (y >= 0 && low) first = `${topic(v.name)} ${ys} 올랐지만, ${peakText}보다는 ${Math.abs(fromPeak).toFixed(0)}% 낮습니다.`;
    else if (y < 0 && low) first = `${topic(v.name)} ${ys} 내렸고, ${peakText}보다 ${Math.abs(fromPeak).toFixed(0)}% 낮습니다.`;
    else if (y >= 0 && near) first = `${topic(v.name)} ${ys} 올라 1년 중 최고 수준 근처입니다.`;
    else first = `${topic(v.name)} ${ys} ${y >= 0 ? "올랐습니다" : "내렸습니다"}.`;
  } else if (low) first = `${topic(v.name)} ${peakText}보다 ${Math.abs(fromPeak).toFixed(0)}% 낮습니다.`;
  else if (near) first = `${topic(v.name)} 1년 중 최고 수준 근처입니다.`;

  const recent =
    m1 === null || Math.abs(m1) < 3 ? null : m1 > 0 ? `최근 한 달은 ${m1.toFixed(0)}% 반등했습니다.` : `최근 한 달은 ${Math.abs(m1).toFixed(0)}% 더 빠졌습니다.`;
  if (!first) return recent ? `${topic(v.name)} ${recent}` : null;
  return recent ? `${first} ${recent}` : first;
}

export function summarizeMarket(views: IndicatorView[], signals: Signal[]): MarketSummary | null {
  const v = new Map(views.filter((x) => x.value !== null).map((x) => [x.id, x]));
  const get = (id: string) => v.get(id) as (IndicatorView & { value: number; date: string }) | undefined;
  const lines: SummaryLine[] = [];

  // 1) 주식
  const sentences = ["kospi", "kosdaq", "sp500", "nasdaq"].flatMap((id) => {
    const x = get(id);
    const st = x ? stockSentence(x) : null;
    return st ? [st] : [];
  });
  if (sentences.length) {
    const kospi = get("kospi");
    let mood = "";
    if (kospi) {
      const peak = Math.max(...kospi.spark.map((p) => p.value));
      const fromPeak = (kospi.value / peak - 1) * 100;
      const m1 = pctOver(kospi.spark, 30) ?? 0;
      mood =
        fromPeak <= -20
          ? m1 >= 5
            ? "한국 증시는 크게 올랐다가 고점에서 많이 내려왔고, 최근엔 반등을 시도하는 중입니다."
            : "한국 증시는 크게 올랐다가 고점에서 많이 내려와 조정을 받는 중입니다."
          : fromPeak <= -10
            ? "한국 증시는 고점에서 한 발 물러나 숨 고르기 중입니다."
            : "한국 증시는 고점 근처에서 강세를 이어가고 있습니다.";
    }
    lines.push({ topic: "주식", text: [mood, ...sentences].filter(Boolean).join(" ") });
  }

  // 2) 돈의 흐름: 외국인, 환율, 금리, 통화량
  const money: string[] = [];
  const foreign = get("foreignKospi");
  if (foreign) {
    const jo = foreign.value / 10000;
    money.push(
      foreign.value < 0
        ? `외국인이 최근 한 달(20거래일) 동안 코스피에서 ${Math.abs(jo).toFixed(1)}조원어치를 팔아 한국 주식에서 돈을 빼고 있습니다`
        : `외국인이 최근 한 달 동안 코스피를 ${jo.toFixed(1)}조원어치 사들여 돈이 들어오고 있습니다`,
    );
  }
  const fx = get("usdkrw");
  if (fx) {
    const m3 = pctOver(fx.spark, 91);
    if (m3 !== null)
      money.push(
        m3 >= 3
          ? `원/달러 환율이 3개월 새 ${m3.toFixed(1)}% 올라(원화 약세) 자금 이탈 압력이 있습니다`
          : m3 <= -3
            ? `환율은 3개월 새 ${Math.abs(m3).toFixed(1)}% 내려(원화 강세) 외환 쪽 부담은 덜합니다`
            : `환율은 ${fmtNum(fx.value)}원 안팎에서 안정적입니다`,
      );
  }
  const base = get("baseRate");
  const ktb = get("ktb3");
  if (base && base.change1y !== null) {
    const ch = base.change1y;
    const rate =
      ch >= 0.25
        ? `기준금리는 1년 새 ${ch.toFixed(2)}%p 올라 ${base.value.toFixed(2)}%로, 돈을 빌리는 비용이 비싸졌습니다`
        : ch <= -0.25
          ? `기준금리는 1년 새 ${Math.abs(ch).toFixed(2)}%p 내려 ${base.value.toFixed(2)}%로, 돈을 빌리기 쉬워졌습니다`
          : `기준금리는 ${base.value.toFixed(2)}%로 1년째 비슷합니다`;
    const k = ktb ? diffOver(ktb.spark, 91) : null;
    money.push(
      k !== null && Math.abs(k) >= 0.2
        ? `${rate}. 시장금리(국고채 3년)는 최근 3개월 ${Math.abs(k).toFixed(2)}%p ${k > 0 ? "올라 대출금리 상승 압력이 있습니다" : "내려 대출금리 부담이 줄고 있습니다"}`
        : rate,
    );
  }
  const m2 = get("m2");
  if (m2) {
    money.push(
      m2.value >= 8
        ? `시중 통화량(M2)은 1년 전보다 ${m2.value.toFixed(1)}% 늘어 돈이 많이 풀린 상태입니다`
        : m2.value >= 3
          ? `시중 통화량(M2)은 1년 전보다 ${m2.value.toFixed(1)}% 늘어 평소 속도로 풀리고 있습니다`
          : `시중 통화량(M2) 증가가 ${m2.value.toFixed(1)}%로 느려 돈이 잘 돌지 않는 편입니다`,
    );
  }
  if (money.length) lines.push({ topic: "돈의 흐름", text: `${money.join(". ")}.` });

  // 3) 경기
  const econ: string[] = [];
  const cli = get("cli");
  if (cli) {
    let falls = 0;
    for (let i = cli.spark.length - 1; i > 0 && cli.spark[i].value < cli.spark[i - 1].value; i--) falls++;
    econ.push(
      cli.value >= 100
        ? falls >= 2
          ? `몇 달 뒤 경기를 미리 보여주는 선행지수는 아직 기준(100) 위(${cli.value.toFixed(1)})지만 ${falls}개월째 꺾이고 있어 경기 확장세가 둔해지는 모습입니다`
          : `선행지수가 기준(100) 위(${cli.value.toFixed(1)})에서 움직여 경기는 아직 확장 쪽입니다`
        : falls >= 2
          ? `선행지수가 기준(100) 아래(${cli.value.toFixed(1)})에서 ${falls}개월째 내려가 경기 둔화 쪽입니다`
          : `선행지수는 기준(100) 아래(${cli.value.toFixed(1)})지만 내림세는 멈췄습니다`,
    );
  }
  const credit = get("krCredit");
  if (credit)
    econ.push(
      credit.value >= 0.9
        ? `회사채 금리가 국고채보다 ${credit.value.toFixed(2)}%p 높아 기업들이 돈 구하기가 빡빡해지고 있습니다`
        : `기업 회사채 금리 차이(${credit.value.toFixed(2)}%p)는 낮아 기업 자금 사정은 무난합니다`,
    );
  const curve = get("t10y2y");
  if (curve)
    econ.push(
      curve.value < 0
        ? `미국은 장단기 금리가 뒤집혀(${signed(curve.value, 2)}%p) 침체 경고등이 켜져 있습니다`
        : `미국 장단기 금리차는 ${signed(curve.value, 2)}%p로 정상입니다`,
    );
  const vix = get("vix");
  if (vix) econ.push(vix.value >= 20 ? `미국 증시 불안 지수(VIX)가 ${vix.value.toFixed(0)}로 높습니다` : `미국 증시 불안 지수(VIX)는 ${vix.value.toFixed(0)}로 낮습니다`);
  if (econ.length) lines.push({ topic: "경기", text: `${econ.join(". ")}.` });

  if (lines.length === 0) return null;

  // 한 줄 결론: 경고·주의 신호 이름을 그대로
  const warn = signals.filter((s) => s.level === "warn").map((s) => s.name);
  const watch = signals.filter((s) => s.level === "watch").map((s) => s.name);
  const headline =
    warn.length > 0
      ? `경고 신호 ${warn.length}개(${warn.join(", ")})${watch.length ? `, 주의 ${watch.length}개(${watch.join(", ")})` : ""}. 나머지는 아직 정상이라, 위기라기보다는 ${warn.length + watch.length >= 3 ? "여러 곳에서 긴장이 커지는" : "일부에서 긴장이 보이는"} 상황입니다.`
      : watch.length > 0
        ? `주의 신호 ${watch.length}개(${watch.join(", ")}) 말고는 정상. 큰 위험 신호는 없지만 지켜볼 부분이 있습니다.`
        : "경기 신호는 모두 정상. 지표상 뚜렷한 위축 신호는 보이지 않습니다.";

  return { headline, lines };
}
