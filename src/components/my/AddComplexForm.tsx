"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  useTransition,
} from "react";
import {
  addComplexAction,
  searchAction,
  type SearchState,
} from "@/app/my/actions";
import { REGIONS } from "@/config/regions";

const input =
  "rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900";
const button =
  "rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900";

/** 지역 고르고 단지 이름 검색 → 후보에서 골라 MY에 추가 */
export function AddComplexForm({ disabled }: { disabled?: boolean }) {
  const [state, search, searching] = useActionState<SearchState, FormData>(
    searchAction,
    {},
  );
  const [region, setRegion] = useState(state.lawdCd ?? "11680");
  const custom = !REGIONS.some((r) => r.code === region);
  const [query, setQuery] = useState("");
  const typed = query.trim();
  // 지금 보이는 결과가 지금 입력·지역에 대한 것인지 (아니면 흐리게)
  const fresh = state.query === typed && state.lawdCd === region;
  const [slow, setSlow] = useState(false);

  // 네이버 검색창처럼 입력하는 동안 자동 검색 (입력이 0.25초 멈추면)
  useEffect(() => {
    if (disabled || !typed || !/^\d{5}$/.test(region)) return;
    const t = setTimeout(() => {
      const fd = new FormData();
      fd.set("lawdCd", region);
      fd.set("query", typed);
      startTransition(() => search(fd));
    }, 250);
    return () => clearTimeout(t);
  }, [typed, region, disabled, search]);

  // 처음 검색하는 지역은 실거래가를 받느라 오래 걸리므로, 1초 넘으면 안내
  useEffect(() => {
    if (!searching) return;
    const t = setTimeout(() => setSlow(true), 1000);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [searching]);
  const [adding, startAdding] = useTransition();
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<{
    text: string;
    error?: boolean;
    n: number;
  } | null>(null);

  // 알림은 3초 뒤 사라짐
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  function add(key: string, form: FormData) {
    setAddingKey(key);
    startAdding(async () => {
      try {
        const r = await addComplexAction(form);
        if (!r.ok) throw new Error();
        setAdded((s) => new Set(s).add(key));
        setToast({
          text: r.existed
            ? `${r.aptName}은(는) 이미 MY에 있는 단지입니다`
            : `${r.aptName} 추가됨 · 10년치 실거래가를 받는 중`,
          n: Date.now(),
        });
      } catch {
        setToast({
          text: "추가하지 못했습니다. 다시 시도해 주세요.",
          error: true,
          n: Date.now(),
        });
      } finally {
        setAddingKey(null);
      }
    });
  }

  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="text-sm font-bold">관심 단지 추가</h2>
      <form action={search} className="mt-3 flex flex-wrap gap-2">
        <select
          aria-label="지역"
          className={input}
          value={custom ? "custom" : region}
          onChange={(e) =>
            setRegion(e.target.value === "custom" ? "" : e.target.value)
          }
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
          placeholder="단지 이름 (예: 래미안, 은마, ㄹㅁㅇ)"
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className={button} disabled={disabled || searching}>
          {searching ? "검색 중…" : "검색"}
        </button>
      </form>
      {searching && slow ? (
        <p className="mt-2 text-xs text-zinc-500">
          처음 검색하는 지역이면 최근 1년 실거래가를 받아오느라 10초쯤 걸립니다.
        </p>
      ) : null}
      {typed && fresh && state.loadedNote ? (
        <p className="mt-2 text-xs text-zinc-500">{state.loadedNote}</p>
      ) : null}
      {state.error && (fresh || !state.query) && !searching ? (
        <p className="mt-2 text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      ) : null}

      {typed && state.candidates?.length ? (
        <ul
          aria-busy={!fresh}
          className={`mt-3 divide-y divide-zinc-100 transition-opacity dark:divide-zinc-800 ${fresh ? "" : "opacity-50"}`}
        >
          {state.candidates.map((c) => {
            const key = `${c.aptSeq}|${c.aptName}|${c.umdName}|${c.jibun}`;
            const done = added.has(key);
            const busy = adding && addingKey === key;
            return (
              <li
                key={key}
                className="flex items-center justify-between gap-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{c.aptName}</p>
                  <p className="text-xs text-zinc-500">
                    {c.umdName} {c.jibun}
                    {c.buildYear ? ` · ${c.buildYear}년 준공` : ""} · 받아 둔
                    거래 {c.deals}건 · 최근 {c.lastDeal}
                  </p>
                </div>
                <form action={(fd) => add(key, fd)}>
                  <input type="hidden" name="lawdCd" value={state.lawdCd} />
                  <input type="hidden" name="aptSeq" value={c.aptSeq ?? ""} />
                  <input type="hidden" name="aptName" value={c.aptName} />
                  <input type="hidden" name="umdName" value={c.umdName} />
                  <input type="hidden" name="jibun" value={c.jibun} />
                  <button
                    disabled={busy || done}
                    className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900"
                  >
                    {busy ? "추가 중…" : done ? "추가됨 ✓" : "추가"}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* 추가 결과 알림 (화면 아래 가운데, 3초 뒤 사라짐) */}
      <div
        aria-live="polite"
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4 pb-[env(safe-area-inset-bottom)]"
      >
        {toast ? (
          <p
            key={toast.n}
            className={`rounded-full px-4 py-2.5 text-sm font-medium shadow-lg ${
              toast.error
                ? "bg-red-600 text-white"
                : "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
            }`}
          >
            {toast.error ? "" : "✓ "}
            {toast.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}
