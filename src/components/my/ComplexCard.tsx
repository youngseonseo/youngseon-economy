import { removeComplexAction, updateHouseholdsAction, updateListingAction } from "@/app/my/actions";
import { computeLiquidity } from "@/lib/liquidity";
import type { MyComplexView } from "@/lib/my-queries";
import { listingHref } from "@/lib/price";
import { LiquidityBadge } from "./LiquidityBadge";
import { PriceChart } from "./PriceChart";

export function ComplexCard({ c, today }: { c: MyComplexView; today: string }) {
  const loading = c.monthsLoaded < c.historyMonths;
  const liq = computeLiquidity(c.trades, c.households, today, c.region);
  return (
    <article className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{c.aptName}</h2>
          <p className="text-xs text-zinc-500">
            {c.regionName} {c.umdName}
            {c.households ? (
              <>
                {" · "}
                <span className="font-medium text-zinc-700 dark:text-zinc-300">{c.households.toLocaleString("ko-KR")}세대</span>
                {c.householdsSource === "manual" ? " (직접 입력)" : ""}
              </>
            ) : null}
          </p>
          <div className="mt-2">
            <LiquidityBadge liq={liq} />
          </div>
        </div>
        <a
          href={listingHref(c)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          현재 매물 보기 ↗
        </a>
      </header>

      {loading ? (
        <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
          {c.syncing
            ? `10년치 실거래가를 받아오는 중입니다 (${c.monthsLoaded}/${c.historyMonths}개월). 화면은 자동으로 갱신됩니다.`
            : `지금까지 ${c.monthsLoaded}/${c.historyMonths}개월을 받았습니다. 나머지는 매일 아침 자동 갱신 때 이어서 받습니다.`}
        </p>
      ) : null}

      <div className="mt-4">
        <PriceChart trades={c.trades} areas={c.areas} today={today} />
      </div>

      <details className="mt-4 text-xs text-zinc-500">
        <summary className="cursor-pointer select-none">설정</summary>
        <form action={updateListingAction} className="mt-2 flex flex-wrap gap-2">
          <input type="hidden" name="id" value={c.id} />
          <input
            name="listingUrl"
            type="url"
            aria-label="매물 링크"
            defaultValue={c.listingUrl ?? ""}
            placeholder="네이버 부동산 단지 페이지 주소 (비우면 네이버 검색으로 연결)"
            className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <button className="rounded-md border border-zinc-300 px-2.5 py-1.5 font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
            링크 저장
          </button>
        </form>
        <form action={updateHouseholdsAction} className="mt-2 flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={c.id} />
          <input
            name="households"
            inputMode="numeric"
            aria-label="세대수"
            defaultValue={c.households ?? ""}
            placeholder="세대수"
            className="w-28 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <button className="rounded-md border border-zinc-300 px-2.5 py-1.5 font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
            세대수 저장
          </button>
          <span>비우고 저장하면 K-apt에서 자동으로 다시 찾습니다.</span>
        </form>
        <form action={removeComplexAction} className="mt-2">
          <input type="hidden" name="id" value={c.id} />
          <button className="text-red-600 hover:underline dark:text-red-400">MY에서 삭제</button>
        </form>
      </details>
    </article>
  );
}
