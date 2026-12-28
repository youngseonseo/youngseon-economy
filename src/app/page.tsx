import { Suspense } from "react";
import { TopNewsItem } from "@/components/TopNewsItem";
import { ListSkeleton } from "@/components/ListSkeleton";
import { DistrictBoard } from "@/components/district/DistrictBoard";
import { MarketBoard } from "@/components/market/MarketBoard";
import { SiteHeader } from "@/components/SiteHeader";
import { windows } from "@/lib/district";
import { getDistrictChanges, getMarket } from "@/lib/my-queries";
import { getTopNews, TOP_NEWS_HOURS } from "@/lib/queries";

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
    <ol className="mt-4 space-y-3">
      {clusters.map((c) => (
        <li key={c.lead.id}>
          <TopNewsItem cluster={c} />
        </li>
      ))}
    </ol>
  );
}

/** 섹션 사이 띠 (네이버처럼 화면 끝까지 이어지는 회색 띠로 구역을 나눔) */
function SectionBand() {
  return <div aria-hidden className="h-2 bg-zinc-100 dark:bg-zinc-900" />;
}

/** 섹션 제목: 왼쪽 빨간 막대 (로고의 빨간 점과 같은 색) */
function SectionTitle({ id, as: Tag = "h2", children }: { id?: string; as?: "h1" | "h2"; children: React.ReactNode }) {
  return (
    <Tag id={id} className="flex items-center gap-2 text-xl font-bold">
      <span aria-hidden className="h-5 w-1 rounded-full bg-[#E24B4A]" />
      {children}
    </Tag>
  );
}

const sectionBox = "mx-auto w-full max-w-3xl px-4";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 pb-16">
        <section aria-labelledby="seoul-districts" className={`${sectionBox} pt-6 pb-10`}>
          <div className="mb-3">
            <SectionTitle id="seoul-districts">서울 구별 아파트값</SectionTitle>
          </div>
          <Suspense fallback={<div className="h-48 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-900" />}>
            <SeoulDistricts />
          </Suspense>
        </section>
        <SectionBand />
        <section aria-labelledby="market" className={`${sectionBox} pt-8 pb-10`}>
          <div className="mb-3">
            <SectionTitle id="market">시장 지표</SectionTitle>
          </div>
          <Suspense fallback={<div className="h-48 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-900" />}>
            <Market />
          </Suspense>
        </section>
        <SectionBand />
        <section aria-labelledby="top-news" className={`${sectionBox} pt-8 pb-8`}>
          <SectionTitle id="top-news" as="h1">
            주요 뉴스
          </SectionTitle>
          <p className="mt-1 text-sm text-zinc-500">
            최근 {TOP_NEWS_HOURS}시간 동안 여러 언론사가 함께 다룬 순 · 구글 급상승 검색어에 오른 기사는 위로
          </p>
          <Suspense fallback={<ListSkeleton rows={6} />}>
            <TopNews />
          </Suspense>
        </section>
      </main>
    </>
  );
}
