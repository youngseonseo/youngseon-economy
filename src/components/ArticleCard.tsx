import type { ReactNode } from "react";
import { cleanSummary, timeAgo } from "@/lib/format";
import type { ArticleCardData } from "@/lib/queries";

type Props = {
  article: ArticleCardData;
  /** 섹션 이름 배지 표시 (여러 섹션이 섞인 목록에서) */
  showSection?: boolean;
  compact?: boolean;
  /** 언론사 이름 앞에 붙일 배지 (주요 뉴스의 보도 수 등) */
  badges?: ReactNode;
  /** 카드 맨 아래 (다른 보도 목록 등) */
  children?: ReactNode;
};

export function ArticleCard({ article, showSection = false, compact = false, badges, children }: Props) {
  const summary = article.aiSummary ?? cleanSummary(article.rssSummary);
  return (
    <article className="group py-4">
      <a href={article.link} target="_blank" rel="noopener noreferrer" className="block">
        <h3
          className={`font-semibold leading-snug text-zinc-900 group-hover:text-blue-700 dark:text-zinc-100 dark:group-hover:text-blue-400 ${
            compact ? "text-[15px]" : "text-base sm:text-[17px]"
          }`}
        >
          {article.title}
        </h3>
        {summary && (
          <p
            className={`mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 ${
              compact ? "line-clamp-2" : "line-clamp-3"
            }`}
          >
            {summary}
          </p>
        )}
      </a>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
        {badges}
        {showSection && article.section && (
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {article.section}
          </span>
        )}
        <span>{article.source}</span>
        <span aria-hidden>·</span>
        <time dateTime={article.publishedAt?.toISOString()}>{timeAgo(article.publishedAt)}</time>
        <a
          href={article.link}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto text-zinc-500 hover:text-blue-700 hover:underline dark:hover:text-blue-400"
        >
          원문 ↗
        </a>
      </div>
      {children}
    </article>
  );
}
