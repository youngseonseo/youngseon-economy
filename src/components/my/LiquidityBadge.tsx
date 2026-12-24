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
          1점 = 거의 안 팔림, 10점 = 매우 잘 팔림. 회전율(1년 거래 ÷ 세대수) 기준이며 단지끼리 비교용 참고 지표입니다.
        </li>
      </ul>
    </details>
  );
}
