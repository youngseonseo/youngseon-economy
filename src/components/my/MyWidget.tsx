import Link from "next/link";
import { getMyComplexes } from "@/lib/my-queries";
import { computeLiquidity, kstToday } from "@/lib/liquidity";
import { areaKey, formatPrice } from "@/lib/price";
import { LiquidityBadge } from "./LiquidityBadge";

/** 홈 화면 상단: 관심 단지별 대표 면적의 최근 실거래가 */
export async function MyWidget() {
  const complexes = await getMyComplexes();
  if (complexes.length === 0) {
    return (
      <Link href="/my" className="block rounded-lg border border-dashed border-zinc-300 px-4 py-3 text-sm text-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:hover:text-zinc-100">
        MY에 관심 아파트를 등록하면 여기서 최근 실거래가를 볼 수 있어요 →
      </Link>
    );
  }
  const today = kstToday();
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {complexes.map((c) => {
        const main = c.areas[0]?.key;
        const deals = c.trades.filter((t) => !t.cancelled && areaKey(t.area) === main);
        const last = deals.at(-1);
        const prev = deals.at(-2);
        const diff = last && prev ? last.price - prev.price : 0;
        return (
          <li key={c.id}>
            <Link
              href="/my"
              className="block rounded-lg border border-zinc-200 px-4 py-3 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600"
            >
              <p className="truncate text-sm font-bold">{c.aptName}</p>
              {last ? (
                <p className="mt-1 flex items-baseline gap-2 tabular-nums">
                  <span className="text-base font-semibold">{formatPrice(last.price)}</span>
                  {diff ? (
                    <span className={`text-xs ${diff > 0 ? "text-red-600 dark:text-red-400" : "text-blue-600 dark:text-blue-400"}`}>
                      {diff > 0 ? "▲" : "▼"} {formatPrice(Math.abs(diff))}
                    </span>
                  ) : null}
                </p>
              ) : (
                <p className="mt-1 text-xs text-zinc-500">실거래가를 받아오는 중…</p>
              )}
              <p className="text-xs text-zinc-500">
                {main ? `전용 ${main}㎡` : ""}
                {last ? ` · ${last.dealDate} · ${last.floor ?? "-"}층` : ""}
                {c.households ? ` · ${c.households.toLocaleString("ko-KR")}세대` : ""}
              </p>
              <p className="mt-1.5">
                <LiquidityBadge liq={computeLiquidity(c.trades, c.households, today)} compact />
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
