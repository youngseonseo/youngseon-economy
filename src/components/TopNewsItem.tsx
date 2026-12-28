import { cleanSummary, timeAgo } from "@/lib/format";
import type { ArticleCardData } from "@/lib/queries";
import type { TopCluster } from "@/lib/top-news";

/**
 * 주요 뉴스 한 건 (카드형):
 * 위: 보도 언론사 수·급상승·섹션 배지와 시각 / 가운데: 제목·요약 2줄 / 아래칸: 다른 언론사 보도 펼치기
 */
export function TopNewsItem({ cluster }: { cluster: TopCluster<ArticleCardData> }) {
  const { lead, others, sources, trend } = cluster;
  const summary = lead.aiSummary ?? cleanSummary(lead.rssSummary);
  return (
    <article className="group rounded-xl border border-zinc-200 bg-white px-4 pt-3.5 pb-3 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
        {sources.length > 1 && (
          <span
            className="rounded bg-zinc-900 px-1.5 py-0.5 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
            title={sources.join(", ")}
          >
            {sources.length}개 언론사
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
        {lead.section && (
          <span className="rounded border border-zinc-200 px-1.5 py-0.5 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
            {lead.section}
          </span>
        )}
        <time className="ml-auto" dateTime={lead.publishedAt?.toISOString()}>
          {timeAgo(lead.publishedAt)}
        </time>
      </div>

      <a href={lead.link} target="_blank" rel="noopener noreferrer" className="mt-2 block">
        <h3 className="text-base leading-snug font-semibold text-zinc-900 group-hover:text-blue-700 sm:text-[17px] dark:text-zinc-100 dark:group-hover:text-blue-400">
          {lead.title}
        </h3>
        {summary && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{summary}</p>}
      </a>

      <div className="mt-3 border-t border-zinc-100 pt-2.5 text-xs text-zinc-500 dark:border-zinc-800">
        {others.length > 0 ? (
          <details className="group/others">
            <summary className="flex cursor-pointer list-none items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">{lead.source}</span> 외 {others.length}곳 보도
              <span className="ml-auto">
                펼쳐 보기 <span className="inline-block transition group-open/others:rotate-180">▾</span>
              </span>
            </summary>
            <ul className="mt-2 space-y-1.5">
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
        ) : (
          <span className="font-medium text-zinc-700 dark:text-zinc-300">{lead.source}</span>
        )}
      </div>
    </article>
  );
}
