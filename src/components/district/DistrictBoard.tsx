"use client";

import { Fragment, useState } from "react";

export type DistrictRow = {
  lawdCd: string;
  name: string;
  qoq: number | null;
  yoy: number | null;
  pairsQoq: number;
  pairsYoy: number;
  dealsRecent: number;
};

const METRICS = [
  { key: "yoy", label: "1년 전 대비" },
  { key: "qoq", label: "직전 3개월 대비" },
] as const;
type Metric = (typeof METRICS)[number]["key"];

/** +2.3% 는 빨강 ▲, -1.1% 는 파랑 ▼ (한국식) */
function Change({ v, size = "lg" }: { v: number | null; size?: "lg" | "sm" }) {
  if (v === null) return <span className="text-zinc-400">-</span>;
  const r = Math.round(v * 10) / 10;
  const tone = r > 0 ? "text-red-600 dark:text-red-400" : r < 0 ? "text-blue-600 dark:text-blue-400" : "text-zinc-500";
  const mark = r > 0 ? "▲" : r < 0 ? "▼" : "–";
  return (
    <span className={`${tone} tabular-nums ${size === "lg" ? "text-sm font-bold sm:text-base" : "text-xs"}`}>
      <span aria-hidden className={size === "lg" ? "mr-0.5 text-[10px]" : "mr-0.5 text-[9px]"}>
        {mark}
      </span>
      {Math.abs(r).toFixed(1)}%
    </span>
  );
}

export function DistrictBoard({
  rows,
  recentLabel,
  compareLabels,
}: {
  rows: DistrictRow[];
  recentLabel: string;
  compareLabels: Record<Metric, string>;
}) {
  const [metric, setMetric] = useState<Metric>("yoy");
  const [all, setAll] = useState(false);
  const other: Metric = metric === "yoy" ? "qoq" : "yoy";
  const sorted = [...rows].sort((a, b) => (b[metric] ?? -999) - (a[metric] ?? -999));
  const valid = rows.map((r) => r[metric]).filter((v): v is number => v !== null);
  const up = valid.filter((v) => v > 0.05).length;
  const down = valid.filter((v) => v < -0.05).length;
  // 기본은 상승 상위 5개 + 하위 5개만 (뉴스가 아래로 밀리지 않게)
  const shown = all || sorted.length <= 10 ? sorted : [...sorted.slice(0, 5), ...sorted.slice(-5)];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">
          상승 <b className="text-red-600 dark:text-red-400">{up}</b>개 구 · 하락{" "}
          <b className="text-blue-600 dark:text-blue-400">{down}</b>개 구
        </p>
        <div className="flex gap-1" role="group" aria-label="비교 기간">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={metric === m.key}
              onClick={() => setMetric(m.key)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                metric === m.key
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <ol className="mt-3 grid grid-cols-5 gap-1">
        {shown.map((r, i) => (
          <Fragment key={r.lawdCd}>
            {!all && sorted.length > 10 && i === 5 ? (
              <li key="gap" className="col-span-5 text-center text-[10px] leading-3 text-zinc-400" aria-hidden>
                ⋯ 중간 {sorted.length - 10}개 구 ⋯
              </li>
            ) : null}
          <li
            title={`최근 3개월 거래 ${r.dealsRecent}건 · 비교 묶음 ${r[metric === "yoy" ? "pairsYoy" : "pairsQoq"]}개`}
            className="rounded-md border border-zinc-200 px-1.5 py-1.5 sm:px-2.5 dark:border-zinc-800"
          >
            <p className="truncate text-[11px] font-medium sm:text-xs">{r.name}</p>
            <p className="leading-tight">
              <Change v={r[metric]} />
            </p>
            <p className="hidden text-[11px] text-zinc-500 sm:block">
              {metric === "yoy" ? "3개월" : "1년"} <Change v={r[other]} size="sm" />
            </p>
          </li>
          </Fragment>
        ))}
      </ol>
      {sorted.length > 10 ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="mt-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          {all ? "상위·하위 5개만 보기 ▴" : `전체 ${sorted.length}개 구 보기 ▾`}
        </button>
      ) : null}
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
        {recentLabel} 계약을 {compareLabels[metric]}과 비교. 국토부 실거래가로 같은 단지·같은 면적 거래끼리 비교해 자체 계산한
        값이라 한국부동산원 공식 지수와 다를 수 있습니다.
      </p>
    </div>
  );
}
