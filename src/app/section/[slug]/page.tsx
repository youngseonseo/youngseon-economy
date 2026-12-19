import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArticleCard } from "@/components/ArticleCard";
import { ListSkeleton } from "@/components/ListSkeleton";
import { SiteHeader } from "@/components/SiteHeader";
import { SECTIONS, SECTION_SLUGS, type Section } from "@/config/feeds";
import { getBySection } from "@/lib/queries";

function sectionFromSlug(slug: string): Section | undefined {
  return SECTIONS.find((s) => SECTION_SLUGS[s] === slug);
}

// 섹션은 7개로 고정이라 빌드 때 페이지 틀을 미리 만듦 (기사 목록은 요청 때 읽음)
export function generateStaticParams() {
  return SECTIONS.map((s) => ({ slug: SECTION_SLUGS[s] }));
}

export async function generateMetadata(props: PageProps<"/section/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const section = sectionFromSlug(slug);
  return { title: section ? `${section} | 영선 경제` : "영선 경제" };
}

async function SectionList({ section }: { section: Section }) {
  const items = await getBySection(section, 50);
  if (items.length === 0) {
    return (
      <p className="py-8 text-sm text-zinc-500">
        아직 {section} 기사가 없습니다. 이 섹션을 다루는 언론사 피드를 추가하면 채워집니다.
      </p>
    );
  }
  return (
    <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
      {items.map((a) => (
        <ArticleCard key={a.id} article={a} />
      ))}
    </div>
  );
}

async function SectionContent({ params }: { params: PageProps<"/section/[slug]">["params"] }) {
  const { slug } = await params;
  const section = sectionFromSlug(slug);
  if (!section) notFound();

  return (
    <>
      <SiteHeader active={section} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16">
        <h1 className="pt-6 text-xl font-bold">{section}</h1>
        <Suspense fallback={<ListSkeleton rows={8} />}>
          <SectionList section={section} />
        </Suspense>
      </main>
    </>
  );
}

// 주소(params)를 읽는 부분은 Suspense 안에 둬야 탭 이동이 바로바로 됨
export default function SectionPage(props: PageProps<"/section/[slug]">) {
  return (
    <Suspense
      fallback={
        <>
          <SiteHeader />
          <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-16">
            <ListSkeleton rows={8} />
          </main>
        </>
      }
    >
      <SectionContent params={props.params} />
    </Suspense>
  );
}
