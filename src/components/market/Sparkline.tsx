"use client";

import { useState } from "react";
import type { IndicatorView } from "@/lib/market";
import { formatValue } from "./format";

type Point = { date: string; value: number };

const W = 120;
const H = 32;
const PAD = 3;

/** 최근 1년 미니 그래프. 마우스/터치를 올리면 그 날짜의 값 */
export function Sparkline({
  points,
  label,
  display,
  unit,
}: {
  points: Point[];
  label: string;
  display: IndicatorView["display"];
  unit?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const format = (v: number) => formatValue({ display, unit }, v);
  if (points.length < 2) return <div className="h-8" />;

  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => PAD + (1 - (v - min) / span) * (H - PAD * 2);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const h = hover === null ? null : points[hover];
  // 0 기준선 (금리차·순매수처럼 부호가 중요한 지표)
  const zero = min < 0 && max > 0 ? y(0) : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block h-8 w-full touch-none text-zinc-400 dark:text-zinc-500"
        role="img"
        aria-label={`${label} 최근 1년: ${points[0].date} ${format(points[0].value)} → ${points.at(-1)!.date} ${format(points.at(-1)!.value)}`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {zero !== null && (
          <line x1={0} x2={W} y1={zero} y2={zero} className="stroke-zinc-300 dark:stroke-zinc-700" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
        )}
        <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {h && hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} className="stroke-zinc-400 dark:stroke-zinc-500" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      {h && hover !== null && (
        <div
          className="pointer-events-none absolute -top-7 z-10 -translate-x-1/2 rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-white tabular-nums dark:bg-zinc-100 dark:text-zinc-900"
          style={{ left: `${Math.min(85, Math.max(15, (hover / (points.length - 1)) * 100))}%` }}
        >
          {h.date} · {format(h.value)}
        </div>
      )}
    </div>
  );
}
