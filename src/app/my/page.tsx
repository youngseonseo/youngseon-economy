import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/ListSkeleton";
import { AddComplexForm } from "@/components/my/AddComplexForm";
import { AutoRefresh } from "@/components/my/AutoRefresh";
import { ComplexCard } from "@/components/my/ComplexCard";
import { type RegionGroup, RegionGroups } from "@/components/my/RegionGroups";
import { SiteHeader } from "@/components/SiteHeader";
import { REGIONS } from "@/config/regions";
import { kstToday } from "@/lib/liquidity";
import { getKeyStatus, getMyComplexes, type MyComplexView } from "@/lib/my-queries";

export const metadata: Metadata = { title: "MY | 영선경제" };

function KeyMissing() {
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
      <p className="font-bold">공공데이터포털 인증키가 필요합니다 (무료)</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>data.go.kr 회원가입 후 &quot;국토교통부_아파트 매매 실거래가 상세 자료&quot;에서 활용신청</li>
        <li>마이페이지의 &quot;일반 인증키(Decoding)&quot; 값을 복사</li>
        <li>
          프로젝트 폴더의 <code>.env</code> 에 <code>DATA_GO_KR_SERVICE_KEY=복사한값</code> 추가 후 서버 재시작
        </li>
      </ol>
    </div>
  );
}

/** 구별로 묶기 (지역 목록 순서, 목록에 없는 지역은 뒤에) */
function groupByRegion(complexes: MyComplexView[], today: string): RegionGroup[] {
  const order = (code: string) => {
    const i = REGIONS.findIndex((r) => r.code === code);
    return i < 0 ? REGIONS.length : i;
  };
  const codes = [...new Set(complexes.map((c) => c.lawdCd))].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  return codes.map((code) => {
    const list = complexes.filter((c) => c.lawdCd === code);
    return {
      code,
      label: list[0].regionName,
      count: list.length,
      content: list.map((c) => <ComplexCard key={c.id} c={c} today={today} />),
    };
  });
}

async function MyContent() {
  const [hasKey, complexes] = await Promise.all([getKeyStatus(), getMyComplexes()]);
  const today = kstToday();
  return (
    <div className="space-y-4">
      {complexes.some((c) => c.syncing) ? <AutoRefresh /> : null}
      {hasKey ? null : <KeyMissing />}
      <AddComplexForm disabled={!hasKey} />
      {complexes.length === 0 && hasKey ? (
        <p className="text-sm text-zinc-500">아직 등록한 단지가 없습니다. 위에서 지역과 단지 이름으로 검색해 추가하세요.</p>
      ) : null}
      <RegionGroups groups={groupByRegion(complexes, today)} />
    </div>
  );
}

export default function MyPage() {
  return (
    <>
      <SiteHeader active="MY" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-16">
        <h1 className="text-xl font-bold">MY 관심 단지</h1>
        <p className="mt-1 mb-4 text-sm text-zinc-500">
          국토교통부 실거래가 10년치 (매일 아침 갱신) · 매물은 외부 사이트로 연결
        </p>
        <Suspense fallback={<ListSkeleton rows={4} />}>
          <MyContent />
        </Suspense>
      </main>
    </>
  );
}
