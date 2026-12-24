import { ArticleCard } from "@/components/ArticleCard";
import { timeAgo } from "@/lib/format";
import type { ArticleCardData } from "@/lib/queries";
import type { TopCluster } from "@/lib/top-news";

/** 주요 뉴스 한 건: 대표 기사 + 보도 언론사 수·급상승 배지 + 다른 언론사 보도 목록 */
export function TopNewsItem({ cluster }: { cluster: TopCluster<ArticleCardData> }) {
  const { lead, others, sources, trend } = cluster;
  const badges = (
    <>
      {sources.length > 1 && (
        <span
          className="rounded bg-zinc-900 px-1.5 py-0.5 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          title={sources.join(", ")}
        >
          {sources.length}개 언론사 보도
        </span>
      )}
      {trend && (
        <span
          className="rounded bg-orange-50 px-1.5 py-0.5 font-medium text-orange-800 dark:bg-orange-950 dark:text-orange-300"
          title={`구글 급상승 검색어 '${trend.keyword}' (검색 ${trend.traffic.toLocaleString("ko-KR")}+회)`}
        >
          <span aria-hidden>↗ </span>검색 급상승 · {trend.keyword}
        </span>
      )}
    </>
  );
  return (
    <ArticleCard article={lead} showSection badges={badges}>
      {others.length > 0 && (
        <details className="group/others mt-2">
          <summary className="cursor-pointer list-none text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
            다른 보도 {others.length}건 <span className="inline-block transition group-open/others:rotate-180">▾</span>
          </summary>
          <ul className="mt-1.5 space-y-1 border-l-2 border-zinc-200 pl-3 dark:border-zinc-800">
            {others.map((o) => (
              <li key={o.id} className="text-[13px] leading-snug">
                <a
                  href={o.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-700 hover:text-blue-700 hover:underline dark:text-zinc-300 dark:hover:text-blue-400"
                >
                  <span className="mr-1.5 text-xs font-medium text-zinc-500">{o.source}</span>
                  {o.title}
                </a>
                <span className="ml-1.5 text-[11px] text-zinc-400">{timeAgo(o.publishedAt)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </ArticleCard>
  );
}
