/** 만원 단위 금액 → "12억 5,000", "9억", "8,500만" */
export function formatPrice(manwon: number): string {
  const eok = Math.floor(manwon / 10000);
  const rest = manwon % 10000;
  if (eok === 0) return `${rest.toLocaleString("ko-KR")}만`;
  return rest === 0 ? `${eok}억` : `${eok}억 ${rest.toLocaleString("ko-KR")}`;
}

/** 축 눈금용 짧은 표기: 125000 → "12.5억" */
export function formatEok(manwon: number): string {
  const v = manwon / 10000;
  return `${Number.isInteger(v) ? v : v.toFixed(1)}억`;
}

/** 전용면적 묶음 키: 84.97㎡ → 84 */
export const areaKey = (area: number) => Math.floor(area);

/** 매물 확인 링크. 등록한 링크가 없으면 네이버 검색 (부동산 매물 영역이 같이 나옴) */
export function listingHref(c: { listingUrl: string | null; aptName: string; umdName: string }): string {
  if (c.listingUrl) return c.listingUrl;
  return `https://search.naver.com/search.naver?query=${encodeURIComponent(`${c.umdName} ${c.aptName} 아파트 매매`.trim())}`;
}
