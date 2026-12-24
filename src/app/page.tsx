import Link from "next/link";
import { Suspense } from "react";
import { ArticleCard } from "@/components/ArticleCard";
import { TopNewsItem } from "@/components/TopNewsItem";
import { ListSkeleton } from "@/components/ListSkeleton";
import { DistrictBoard } from "@/components/district/DistrictBoard";
import { MarketBoard } from "@/components/market/MarketBoard";
import { SiteHeader } from "@/components/SiteHeader";
import { SECTION_SLUGS } from "@/config/feeds";
import { windows } from "@/lib/district";
import { getDistrictChanges, getMarket } from "@/lib/my-queries";
import { getSectionPreviews, getTopNews, TOP_NEWS_HOURS } from "@/lib/queries";

/** 서울 25개 구 아파트값 변동률 */
async function SeoulDistricts() {
  const rows = await getDistrictChanges();
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-zinc-300 px-4 py-3 text-sm text-zinc-500 dark:border-zinc-700">
        구별 데이터를 준비 중입니다. 실거래가 인증키가 있으면 서버가 처음 한 번 2분쯤 받아 옵니다.
      </p>
    );
  }
  const w = windows(rows[0].computedAt);
  return (
    <DistrictBoard
      rows={rows}
      periodLabels={{
        mom: `${w.lastMonthLabel} 계약을 ${w.monthBeforeLabel}과 비교 (한 달치라 출렁임이 큼)`,
        qoq: `${w.recentLabel} 계약을 직전 3개월(${w.prevLabel})과 비교`,
        yoy: `${w.recentLabel} 계약을 1년 전(${w.yearAgoLabel})과 비교`,
      }}
    />
  );
}

/** 주가지수·돈의 흐름·경기 위축 신호 */
async function Market() {
  const { views, signals, summary } = await getMarket();
  return <MarketBoard views={views} signals={signals} summary={summary} />;
}

/** 주요 뉴스: 여러 언론사가 함께 다룬 사건 순 (경제와 무관한 기사 제외) */
async function TopNews() {
  const clusters = await getTopNews(8);
  if (clusters.length === 0) {
    return <p className="py-8 text-sm text-zinc-500">최근 {TOP_NEWS_HOURS}시간 동안 새 기사가 없습니다.</p>;
  }
  return (
    <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
      {clusters.map((c) => (
        <TopNewsItem key={c.lead.id} cluster={c} />
      ))}
    </div>
  );
}

/** 섹션별 최신 3건 */
async function SectionPreviews() {
  const previews = await getSectionPreviews(3);
  return (
    <div className="grid gap-x-8 sm:grid-cols-2">
      {previews.map(({ section, articles }) => (
        <section key={section} className="border-t border-zinc-200 pt-4 pb-2 dark:border-zinc-800">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-bold">{section}</h2>
            <Link
              href={`/section/${SECTION_SLUGS[section]}`}
              className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              더보기 →
            </Link>
          </div>
          {articles.length === 0 ? (
            <p className="py-4 text-sm text-zinc-500">아직 기사가 없습니다.</p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {articles.map((a) => (
                <ArticleCard key={a.id} article={a} compact />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16">
        <section aria-labelledby="seoul-districts" className="pt-6">
          <h2 id="seoul-districts" className="mb-2 text-sm font-bold">
            서울 구별 아파트값
          </h2>
          <Suspense fallback={<div className="h-48 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-900" />}>
            <SeoulDistricts />
          </Suspense>
        </section>
        <section aria-labelledby="market" className="pt-6">
          <h2 id="market" className="mb-2 text-sm font-bold">
            시장 지표
          </h2>
          <Suspense fallback={<div className="h-48 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-900" />}>
            <Market />
          </Suspense>
        </section>
        <section className="pt-6 pb-8">
          <h1 className="text-xl font-bold">주요 뉴스</h1>
          <p className="mt-1 text-sm text-zinc-500">
            최근 {TOP_NEWS_HOURS}시간 동안 여러 언론사가 함께 다룬 순 · 구글 급상승 검색어에 오른 기사는 위로
          </p>
          <Suspense fallback={<ListSkeleton rows={6} />}>
            <TopNews />
          </Suspense>
        </section>
        <Suspense fallback={<ListSkeleton rows={6} />}>
          <SectionPreviews />
        </Suspense>
      </main>
    </>
  );
}
