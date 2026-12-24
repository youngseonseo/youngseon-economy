import { GROUP_LABELS, HIDDEN_INDICATORS, type IndicatorGroup } from "@/config/indicators";
import type { IndicatorView, Signal, SignalLevel } from "@/lib/market";
import type { MarketSummary } from "@/lib/market-summary";
import { formatChange, formatValue } from "./format";
import { Sparkline } from "./Sparkline";

const GROUPS: IndicatorGroup[] = ["stock", "money", "risk"];

/** 상태 표시: 색만으로 구분하지 않도록 모양·글자도 다르게 */
const LEVEL: Record<SignalLevel, { mark: string; label: string; tone: string }> = {
  ok: { mark: "●", label: "정상", tone: "text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950" },
  watch: { mark: "▲", label: "주의", tone: "text-amber-800 bg-amber-50 dark:text-amber-300 dark:bg-amber-950" },
  warn: { mark: "■", label: "경고", tone: "text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950" },
};

const shortDate = (d: string, monthly: boolean) =>
  monthly ? `${d.slice(2, 4)}.${d.slice(5, 7)}월` : `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;

function Change({ v }: { v: IndicatorView }) {
  if (v.display === "sum20") return <span className="text-[11px] text-zinc-500">최근 20거래일 합계</span>;
  if (v.change === null) return null;
  const flat = Math.abs(v.change) < 0.005;
  const tone = flat ? "text-zinc-500" : v.change > 0 ? "text-red-600 dark:text-red-400" : "text-blue-600 dark:text-blue-400";
  return (
    <span className={`text-xs tabular-nums ${tone}`}>
      <span aria-hidden className="mr-0.5 text-[9px]">
        {flat ? "–" : v.change > 0 ? "▲" : "▼"}
      </span>
      <span className="sr-only">{flat ? "보합" : v.change > 0 ? "상승" : "하락"}</span>
      {formatChange(v.display, v.change)}
    </span>
  );
}

function Tile({ v }: { v: IndicatorView & { value: number; date: string } }) {
  const y = v.change1y;
  return (
    <li className="rounded-lg border border-zinc-200 px-3 pt-2 pb-1.5 dark:border-zinc-800" title={v.hint}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-xs text-zinc-600 dark:text-zinc-400">{v.name}</span>
        <span className="shrink-0 text-[10px] text-zinc-400 tabular-nums">{shortDate(v.date, v.monthly)}</span>
      </div>
      <div className="text-sm font-bold tabular-nums sm:text-base">{formatValue(v, v.value)}</div>
      <div className="flex items-baseline justify-between gap-2">
        <Change v={v} />
        {y !== null && (
          <span className="text-[10px] text-zinc-500 tabular-nums">
            1년 {y >= 0 ? "+" : "−"}
            {formatChange(v.display, y)}
          </span>
        )}
      </div>
      <div className="mt-1">
        <Sparkline points={v.spark} label={v.name} display={v.display} unit={v.unit} />
      </div>
    </li>
  );
}

/** 지금 상황 쉬운 말 요약 */
function SummaryBox({ summary }: { summary: MarketSummary }) {
  return (
    <div className="rounded-lg bg-zinc-50 px-3.5 py-3 dark:bg-zinc-900">
      <h3 className="text-xs font-bold text-zinc-500">지금 상황 한눈에</h3>
      <p className="mt-1 text-sm leading-relaxed font-medium">{summary.headline}</p>
      <dl className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-zinc-700 dark:text-zinc-300">
        {summary.lines.map((l) => (
          <div key={l.topic} className="flex gap-2">
            <dt className="w-14 shrink-0 font-bold text-zinc-900 dark:text-zinc-100">{l.topic}</dt>
            <dd>{l.text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[11px] text-zinc-400">아래 지표 값으로 자동 작성한 설명이며 투자 조언이 아닙니다.</p>
    </div>
  );
}

export function MarketBoard({
  views,
  signals,
  summary,
}: {
  views: IndicatorView[];
  signals: Signal[];
  summary: MarketSummary | null;
}) {
  const visible = views.filter((v) => !HIDDEN_INDICATORS.has(v.id));
  const missing = [...new Set(visible.filter((v) => v.missingKey).map((v) => v.missingKey!))];
  const counts = { warn: 0, watch: 0, ok: 0 };
  for (const s of signals) counts[s.level]++;

  return (
    <div className="space-y-4">
      {summary && <SummaryBox summary={summary} />}
      {missing.length > 0 && (
        <p className="rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-xs text-zinc-500 dark:border-zinc-700">
          {missing.map((m) => (m === "ECOS" ? "한국 지표(ECOS_API_KEY)" : "해외 지표(FRED_API_KEY)")).join(", ")}는 .env 에 인증키를 넣으면
          표시됩니다. 키를 넣고 서버를 다시 켜면 바로 받아 옵니다.
        </p>
      )}

      {signals.length > 0 && (
        <div>
          <h3 className="mb-1.5 flex items-baseline gap-2 text-xs font-bold">
            경기 신호
            <span className="font-normal text-zinc-500">
              경고 {counts.warn} · 주의 {counts.watch} · 정상 {counts.ok}
            </span>
          </h3>
          <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {[...signals]
              .sort((a, b) => ["warn", "watch", "ok"].indexOf(a.level) - ["warn", "watch", "ok"].indexOf(b.level))
              .map((s) => (
                <li key={s.id} className="flex items-baseline gap-2 px-3 py-1.5 text-xs">
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${LEVEL[s.level].tone}`}>
                    <span aria-hidden className="mr-0.5">
                      {LEVEL[s.level].mark}
                    </span>
                    {LEVEL[s.level].label}
                  </span>
                  <span className="shrink-0 font-medium">{s.name}</span>
                  <span className="text-zinc-600 dark:text-zinc-400">{s.text}</span>
                </li>
              ))}
          </ul>
        </div>
      )}

      {GROUPS.map((g) => {
        const tiles = visible.filter((v): v is IndicatorView & { value: number; date: string } => v.group === g && v.value !== null && v.date !== null);
        if (tiles.length === 0) return null;
        return (
          <div key={g}>
            <h3 className="mb-1.5 text-xs font-bold">{GROUP_LABELS[g]}</h3>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {tiles.map((v) => (
                <Tile key={v.id} v={v} />
              ))}
            </ul>
          </div>
        );
      })}

      <p className="text-[11px] leading-relaxed text-zinc-500">
        전일 종가 기준(실시간 아님). 한국은행 ECOS·미국 연준 FRED 공식 자료. 등락은 직전 발표 대비, 빨강 ▲ 상승 · 파랑 ▼ 하락. 경기 신호의
        정상·주의·경고는 흔히 쓰는 참고 기준으로 나눈 것이고 예측이 아닙니다. 타일에 마우스를 올리면 설명이 나옵니다.
      </p>
    </div>
  );
}
