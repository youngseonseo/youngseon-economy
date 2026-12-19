"use client";

import { useActionState, useState } from "react";
import { addComplexAction, searchAction, type SearchState } from "@/app/my/actions";
import { REGIONS } from "@/config/regions";

const input =
  "rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900";
const button =
  "rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900";

/** 지역 고르고 단지 이름 검색 → 후보에서 골라 MY에 추가 */
export function AddComplexForm({ disabled }: { disabled?: boolean }) {
  const [state, search, searching] = useActionState<SearchState, FormData>(searchAction, {});
  const [region, setRegion] = useState(state.lawdCd ?? "11680");
  const custom = !REGIONS.some((r) => r.code === region);

  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="text-sm font-bold">관심 단지 추가</h2>
      <form action={search} className="mt-3 flex flex-wrap gap-2">
        <select
          aria-label="지역"
          className={input}
          value={custom ? "custom" : region}
          onChange={(e) => setRegion(e.target.value === "custom" ? "" : e.target.value)}
        >
          {REGIONS.map((r) => (
            <option key={r.code} value={r.code}>
              {r.name}
            </option>
          ))}
          <option value="custom">직접 입력 (시군구 코드)</option>
        </select>
        {custom ? (
          <input
            aria-label="시군구 코드 5자리"
            className={`${input} w-32`}
            placeholder="예: 26350"
            inputMode="numeric"
            maxLength={5}
            value={region}
            onChange={(e) => setRegion(e.target.value.replace(/\D/g, ""))}
          />
        ) : null}
        <input type="hidden" name="lawdCd" value={region} />
        <input
          name="query"
          aria-label="단지 이름"
          className={`${input} min-w-0 flex-1`}
          placeholder="단지 이름 (예: 래미안, 은마)"
          defaultValue={state.query}
        />
        <button className={button} disabled={disabled || searching}>
          {searching ? "검색 중…" : "검색"}
        </button>
      </form>
      {searching ? (
        <p className="mt-2 text-xs text-zinc-500">처음 검색하는 지역이면 최근 1년 실거래가를 받아오느라 10초쯤 걸립니다.</p>
      ) : null}
      {state.loadedNote ? <p className="mt-2 text-xs text-zinc-500">{state.loadedNote}</p> : null}
      {state.error ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{state.error}</p> : null}

      {state.candidates?.length ? (
        <ul className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
          {state.candidates.map((c) => (
            <li key={`${c.aptSeq}|${c.aptName}|${c.umdName}|${c.jibun}`} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{c.aptName}</p>
                <p className="text-xs text-zinc-500">
                  {c.umdName} {c.jibun}
                  {c.buildYear ? ` · ${c.buildYear}년 준공` : ""} · 받아 둔 거래 {c.deals}건 · 최근 {c.lastDeal}
                </p>
              </div>
              <form action={addComplexAction}>
                <input type="hidden" name="lawdCd" value={state.lawdCd} />
                <input type="hidden" name="aptSeq" value={c.aptSeq ?? ""} />
                <input type="hidden" name="aptName" value={c.aptName} />
                <input type="hidden" name="umdName" value={c.umdName} />
                <input type="hidden" name="jibun" value={c.jibun} />
                <button className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
                  추가
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
