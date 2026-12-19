import Link from "next/link";
import { Suspense } from "react";
import { SECTIONS, SECTION_SLUGS, type Section } from "@/config/feeds";
import { clock } from "@/lib/format";
import { getLastUpdated } from "@/lib/queries";

async function LastUpdated() {
  const at = await getLastUpdated();
  return <span>업데이트 {clock(at)}</span>;
}

/** 상단 제목 + 섹션 탭. active가 없으면 "주요 뉴스" 탭이 선택됨 */
export function SiteHeader({ active }: { active?: Section | "MY" }) {
  const tabs: { label: string; href: string; on: boolean }[] = [
    { label: "주요 뉴스", href: "/", on: !active },
    { label: "MY", href: "/my", on: active === "MY" },
    ...SECTIONS.map((s) => ({ label: s, href: `/section/${SECTION_SLUGS[s]}`, on: s === active })),
  ];

  return (
    <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="mx-auto max-w-3xl px-4">
        <div className="flex items-baseline justify-between pt-4 pb-2">
          <Link href="/" aria-label="영선경제 홈" className="flex items-baseline gap-1 leading-none">
            <span className="font-logo text-[26px] tracking-tight">영선경제</span>
            <span aria-hidden className="inline-block size-2 rounded-full bg-[#E24B4A]" />
          </Link>
          <p className="text-xs text-zinc-500">
            <Suspense fallback={<span>&nbsp;</span>}>
              <LastUpdated />
            </Suspense>
            <span className="hidden sm:inline"> · 1시간마다 갱신</span>
          </p>
        </div>
        <nav aria-label="섹션" className="-mx-4 overflow-x-auto px-4">
          <ul className="flex gap-1 whitespace-nowrap">
            {tabs.map((t) => (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={t.on ? "page" : undefined}
                  className={`inline-block border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                    t.on
                      ? "border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
                      : "border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  {t.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
