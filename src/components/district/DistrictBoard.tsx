"use client";

import { Fragment, useState } from "react";

export type DistrictRow = {
  lawdCd: string;
  name: string;
  mom: number | null;
  qoq: number | null;
  yoy: number | null;
  pairsMom: number;
  pairsQoq: number;
  pairsYoy: number;
  dealsRecent: number;
};

const METRICS = [
  { key: "mom", label: "1개월", pairs: "pairsMom", short: "1개월" },
  { key: "qoq", label: "3개월", pairs: "pairsQoq", short: "3개월" },
  { key: "yoy", label: "1년", pairs: "pairsYoy", short: "1년" },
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
  periodLabels,
}: {
  rows: DistrictRow[];
  /** 지표별 "무엇을 무엇과 비교했는지" 설명 */
  periodLabels: Record<Metric, string>;
}) {
  const [metric, setMetric] = useState<Metric>("yoy");
  const [all, setAll] = useState(false);
  // 타일 아래 작은 숫자: 1년 보기일 땐 1개월, 그 외엔 1년
  const other: Metric = metric === "yoy" ? "mom" : "yoy";
  const otherLabel = METRICS.find((m) => m.key === other)!.short;
  const pairsKey = METRICS.find((m) => m.key === metric)!.pairs;
  const sorted = [...rows].sort((a, b) => (b[metric] ?? -999) - (a[metric] ?? -999));
  const valid = rows.map((r) => r[metric]).filter((v): v is number => v !== null);
  const up = valid.filter((v) => v > 0.05).length;
  const down = valid.filter((v) => v < -0.05).length;
  // 기본은 상승 상위 5개 + 하위 5개만 (뉴스가 아래로 밀리지 않게)
  // 값이 없는 구('-')는 상위·하위 5개에서 빼고 전체 보기 맨 끝에만
  const ranked = sorted.filter((r) => r[metric] !== null);
  const shown = all || ranked.length <= 10 ? sorted : [...ranked.slice(0, 5), ...ranked.slice(-5)];
  const hidden = sorted.length - shown.length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">
          상승 <b className="text-red-600 dark:text-red-400">{up}</b>개 구 · 하락{" "}
          <b className="text-blue-600 dark:text-blue-400">{down}</b>개 구
        </p>
        <div className="flex items-center gap-1" role="group" aria-label="비교 기간">
          <span className="mr-1 text-xs text-zinc-500">직전 대비</span>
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
            {!all && hidden > 0 && i === 5 ? (
              <li key="gap" className="col-span-5 text-center text-[10px] leading-3 text-zinc-400" aria-hidden>
                ⋯ 나머지 {hidden}개 구 ⋯
              </li>
            ) : null}
          <li
            title={`최근 3개월 거래 ${r.dealsRecent}건 · 비교 묶음 ${r[pairsKey]}개`}
            className="rounded-md border border-zinc-200 px-1.5 py-1.5 sm:px-2.5 dark:border-zinc-800"
          >
            <p className="truncate text-[11px] font-medium sm:text-xs">{r.name}</p>
            <p className="leading-tight">
              <Change v={r[metric]} />
            </p>
            <p className="hidden text-[11px] text-zinc-500 sm:block">
              {otherLabel} <Change v={r[other]} size="sm" />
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
        {periodLabels[metric]}. {rows.some((r) => r[metric] === null) ? "'-'는 비교할 거래가 적어 계산하지 않은 구. " : ""} 국토부 실거래가로 같은 단지·같은 면적 거래끼리 비교해 자체 계산한
        값이라 한국부동산원 공식 지수와 다를 수 있습니다.
      </p>
    </div>
  );
}
