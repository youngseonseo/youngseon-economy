import type { Liquidity } from "@/lib/liquidity";

/** 환금성 1~10: 10칸 막대 + 점수, 펼치면 계산 근거 */
export function LiquidityBadge({ liq, compact }: { liq: Liquidity; compact?: boolean }) {
  const bar = (
    <span className="inline-flex gap-[2px]" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 w-1.5 rounded-[2px] ${
            liq.score !== null && i < liq.score ? "bg-blue-600 dark:bg-blue-400" : "bg-zinc-200 dark:bg-zinc-800"
          }`}
        />
      ))}
    </span>
  );
  const text =
    liq.score === null ? (
      <span className="text-zinc-500">환금성: 세대수 필요</span>
    ) : (
      <span>
        환금성 <b className="tabular-nums">{liq.score}</b>
        <span className="text-zinc-500">/10 · {liq.label}</span>
      </span>
    );

  if (compact) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs" aria-label={liq.score === null ? "환금성 계산 불가" : `환금성 10점 중 ${liq.score}점`}>
        {bar}
        {text}
      </span>
    );
  }
  return (
    <details className="text-sm">
      <summary className="inline-flex cursor-pointer list-none items-center gap-2 select-none">
        {bar}
        {text}
        <span className="text-xs text-zinc-400">근거 ▾</span>
      </summary>
      <ul className="mt-2 space-y-0.5 text-xs text-zinc-500">
        {liq.score === null ? (
          <li>세대수를 알면 회전율로 계산합니다. 아래 &quot;설정&quot;에서 직접 입력할 수 있어요.</li>
        ) : (
          liq.reasons.map((r) => <li key={r}>· {r}</li>)
        )}
        <li>· 최근 3개월 거래 {liq.deals3m}건</li>
        <li className="pt-1 text-zinc-400">
          1점 = 거의 안 팔림, 10점 = 매우 잘 팔림.{" "}
          {liq.legacy
            ? "지금은 연간 회전율(1년 거래 ÷ 세대수) 구간으로 낸 임시 점수이고, 구 평균 데이터가 준비되면 평시 40%·하락장 40%·꾸준함 20% 종합 점수로 바뀝니다."
            : "회전율(거래 ÷ 세대수)을 같은 구 평균과 비교해 평시 40%·하락장 40%·꾸준함 20%로 합친 참고 지표입니다 (구 평균의 1배 = 5.5점, 2배 = 8.5점, 0.5배 = 2.5점)."}
        </li>
      </ul>
    </details>
  );
}
