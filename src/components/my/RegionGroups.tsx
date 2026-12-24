"use client";

import { type ReactNode, useState } from "react";

export type RegionGroup = { code: string; label: string; count: number; content: ReactNode };

/** 관심 단지를 구별로 묶어 보여주고, 구를 고르면 그 구 단지만 */
export function RegionGroups({ groups }: { groups: RegionGroup[] }) {
  const [selected, setSelected] = useState<string>("all");
  const total = groups.reduce((a, g) => a + g.count, 0);
  // 고른 구가 삭제돼 사라졌으면 전체로
  const current = selected !== "all" && !groups.some((g) => g.code === selected) ? "all" : selected;
  const shown = current === "all" ? groups : groups.filter((g) => g.code === current);

  const chip = (key: string, label: string, count: number) => (
    <button
      key={key}
      type="button"
      aria-pressed={current === key}
      onClick={() => setSelected(key)}
      className={`rounded-full px-3 py-1 text-sm ${
        current === key
          ? "bg-zinc-900 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          : "border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
      }`}
    >
      {label} <span className="tabular-nums opacity-70">{count}</span>
    </button>
  );

  return (
    <div className="space-y-6">
      {groups.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="구별 보기">
          {chip("all", "전체", total)}
          {groups.map((g) => chip(g.code, g.label.replace(/^서울 /, ""), g.count))}
        </div>
      )}
      {shown.map((g) => (
        <section key={g.code} aria-label={g.label} className="space-y-4">
          <h2 className="flex items-baseline gap-2 text-lg font-bold">
            {g.label}
            <span className="text-sm font-normal text-zinc-500">{g.count}개 단지</span>
          </h2>
          {g.content}
        </section>
      ))}
    </div>
  );
}
