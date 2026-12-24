"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { TradePoint } from "@/lib/my-queries";
import { areaKey, formatEok, formatPrice } from "@/lib/price";

const RANGES = [
  { label: "1년", years: 1 },
  { label: "3년", years: 3 },
  { label: "5년", years: 5 },
  { label: "10년", years: 10 },
] as const;

const HEIGHT = 240;
const PAD = { top: 12, right: 12, bottom: 26, left: 48 };

const toTime = (d: string) => new Date(`${d}T00:00:00+09:00`).getTime();

function niceStep(span: number, ticks: number) {
  const raw = span / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const chip = (on: boolean) =>
  `rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
    on
      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
      : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
  }`;

/** 면적별 실거래가: 거래 하나하나는 점, 분기별 중간값은 선 */
export function PriceChart({
  trades,
  areas,
  today,
}: {
  trades: TradePoint[];
  areas: { key: number; count: number }[];
  /** 기준일 YYYY-MM-DD (서버에서 받아 서버·브라우저 렌더 결과를 맞춤) */
  today: string;
}) {
  const [area, setArea] = useState(areas[0]?.key);
  const [years, setYears] = useState<number>(10);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const forArea = useMemo(() => trades.filter((t) => areaKey(t.area) === area), [trades, area]);
  const now = toTime(today) + 86400_000;
  const from = now - years * 365.25 * 86400_000;
  const points = useMemo(
    () => forArea.filter((t) => !t.cancelled && toTime(t.dealDate) >= from).map((t) => ({ ...t, time: toTime(t.dealDate) })),
    [forArea, from],
  );

  const quarters = useMemo(() => {
    const groups = new Map<string, { time: number[]; price: number[] }>();
    for (const p of points) {
      const [y, m] = p.dealDate.split("-").map(Number);
      const key = `${y}-${Math.ceil(m / 3)}`;
      const g = groups.get(key) ?? { time: [], price: [] };
      g.time.push(p.time);
      g.price.push(p.price);
      groups.set(key, g);
    }
    return [...groups.values()]
      .map((g) => ({ time: median(g.time), price: median(g.price) }))
      .sort((a, b) => a.time - b.time);
  }, [points]);

  if (!areas.length) return <p className="py-6 text-sm text-zinc-500">아직 거래 데이터가 없습니다.</p>;

  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const prices = points.map((p) => p.price);
  const lo = prices.length ? Math.min(...prices) : 0;
  const hi = prices.length ? Math.max(...prices) : 1;
  const step = niceStep(Math.max(hi - lo, hi * 0.1, 1000), 4);
  const yMin = Math.max(0, Math.floor(lo / step) * step);
  const yMax = Math.ceil(hi / step) * step || step;
  const x = (t: number) => PAD.left + ((t - from) / (now - from)) * plotW;
  const y = (p: number) => PAD.top + (1 - (p - yMin) / (yMax - yMin)) * plotH;

  const yTicks: number[] = [];
  for (let v = yMin; v <= yMax + 1; v += step) yTicks.push(v);
  const startYear = new Date(from).getFullYear() + 1;
  const endYear = new Date(now).getFullYear();
  const yearEvery = Math.ceil((endYear - startYear + 1) / Math.max(2, Math.floor(plotW / 70)));
  const xTicks: number[] = [];
  for (let yr = startYear; yr <= endYear; yr += yearEvery) xTicks.push(yr);

  // 거래가 없는 분기가 끼면(약 반년 이상 공백) 선을 끊어서 없는 추세를 그리지 않음
  const GAP_MS = 200 * 86400_000;
  const line = quarters
    .map((q, i) => {
      const move = i === 0 || q.time - quarters[i - 1].time > GAP_MS;
      return `${move ? "M" : "L"}${x(q.time).toFixed(1)},${y(q.price).toFixed(1)}`;
    })
    .join("");
  const hovered = hover !== null ? points[hover] : null;

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let best = -1;
    let bestD = 24 * 24;
    points.forEach((p, i) => {
      const d = (x(p.time) - mx) ** 2 + (y(p.price) - my) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    setHover(best >= 0 ? best : null);
  }

  const recent = [...forArea].reverse().slice(0, 8);
  const latest = points.at(-1);
  const max = points.reduce<(typeof points)[number] | undefined>((m, p) => (!m || p.price > m.price ? p : m), undefined);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="전용면적">
          {areas.slice(0, 6).map((a) => (
            <button key={a.key} type="button" className={chip(a.key === area)} onClick={() => setArea(a.key)}>
              {a.key}㎡
            </button>
          ))}
        </div>
        <div className="flex gap-1" role="group" aria-label="기간">
          {RANGES.map((r) => (
            <button key={r.years} type="button" className={chip(r.years === years)} onClick={() => setYears(r.years)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-zinc-500">최근 거래</dt>
          <dd className="font-semibold tabular-nums">{latest ? formatPrice(latest.price) : "-"}</dd>
          <dd className="text-xs text-zinc-500">{latest ? `${latest.dealDate} · ${latest.floor ?? "-"}층` : ""}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500">기간 최고가</dt>
          <dd className="font-semibold tabular-nums">{max ? formatPrice(max.price) : "-"}</dd>
          <dd className="text-xs text-zinc-500">{max?.dealDate ?? ""}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500">거래 건수</dt>
          <dd className="font-semibold tabular-nums">{points.length}건</dd>
          <dd className="text-xs text-zinc-500">최근 {years}년</dd>
        </div>
      </dl>

      <div ref={box} className="relative mt-3">
        <svg width={width} height={HEIGHT} role="img" aria-label={`전용 ${area}㎡ 최근 ${years}년 실거래가 추이`}>
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className="stroke-zinc-200 dark:stroke-zinc-800" />
              <text x={PAD.left - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-zinc-500 text-[11px] tabular-nums">
                {formatEok(v)}
              </text>
            </g>
          ))}
          {xTicks.map((yr) => {
            const tx = x(new Date(`${yr}-01-01T00:00:00+09:00`).getTime());
            return (
              <text key={yr} x={tx} y={HEIGHT - 8} textAnchor="middle" className="fill-zinc-500 text-[11px] tabular-nums">
                {yr}
              </text>
            );
          })}
          {points.map((p, i) => (
            <circle
              key={i}
              cx={x(p.time)}
              cy={y(p.price)}
              r={i === hover ? 5 : 2.5}
              className={i === hover ? "fill-blue-600 stroke-white dark:fill-blue-400 dark:stroke-zinc-950" : "fill-blue-600/35 dark:fill-blue-400/40"}
              strokeWidth={i === hover ? 2 : 0}
            />
          ))}
          <path d={line} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-blue-600 dark:stroke-blue-400" />
          <rect
            x={PAD.left}
            y={PAD.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {hovered ? (
          <div
            className="pointer-events-none absolute z-10 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs shadow-sm dark:border-zinc-700 dark:bg-zinc-900"
            style={{
              left: Math.min(x(hovered.time) + 10, width - 150),
              top: Math.max(0, y(hovered.price) - 48),
            }}
          >
            <p className="font-semibold tabular-nums">{formatPrice(hovered.price)}</p>
            <p className="text-zinc-500">
              {hovered.dealDate} · {hovered.floor ?? "-"}층 · {hovered.area}㎡
            </p>
          </div>
        ) : null}
        <p className="text-xs text-zinc-500">점: 거래 1건 · 선: 분기별 중간값, 거래 없는 기간은 끊김 (해제된 거래 제외)</p>
      </div>

      <table className="mt-4 w-full text-sm">
        <caption className="sr-only">전용 {area}㎡ 최근 거래</caption>
        <thead>
          <tr className="text-left text-xs text-zinc-500">
            <th className="py-1 font-normal">계약일</th>
            <th className="py-1 font-normal">층</th>
            <th className="py-1 font-normal">전용</th>
            <th className="py-1 text-right font-normal">거래가</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 tabular-nums dark:divide-zinc-800">
          {recent.map((t, i) => (
            <tr key={i} className={t.cancelled ? "text-zinc-400 line-through" : ""}>
              <td className="py-1.5">{t.dealDate}</td>
              <td className="py-1.5">{t.floor ?? "-"}</td>
              <td className="py-1.5">{t.area}㎡</td>
              <td className="py-1.5 text-right font-medium">
                {formatPrice(t.price)}
                {t.cancelled ? <span className="ml-1 text-xs no-underline">해제</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
