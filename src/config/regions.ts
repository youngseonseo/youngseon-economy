/**
 * 실거래가 조회용 시군구 코드 (법정동코드 앞 5자리).
 * 목록에 없는 지역은 MY 화면에서 코드를 직접 입력하면 됩니다.
 * 코드 찾기: 행정표준코드관리시스템 https://www.code.go.kr → 법정동코드 조회 (10자리 중 앞 5자리)
 */
export type Region = { code: string; name: string };

export const REGIONS: Region[] = [
  { code: "11110", name: "서울 종로구" },
  { code: "11140", name: "서울 중구" },
  { code: "11170", name: "서울 용산구" },
  { code: "11200", name: "서울 성동구" },
  { code: "11215", name: "서울 광진구" },
  { code: "11230", name: "서울 동대문구" },
  { code: "11260", name: "서울 중랑구" },
  { code: "11290", name: "서울 성북구" },
  { code: "11305", name: "서울 강북구" },
  { code: "11320", name: "서울 도봉구" },
  { code: "11350", name: "서울 노원구" },
  { code: "11380", name: "서울 은평구" },
  { code: "11410", name: "서울 서대문구" },
  { code: "11440", name: "서울 마포구" },
  { code: "11470", name: "서울 양천구" },
  { code: "11500", name: "서울 강서구" },
  { code: "11530", name: "서울 구로구" },
  { code: "11545", name: "서울 금천구" },
  { code: "11560", name: "서울 영등포구" },
  { code: "11590", name: "서울 동작구" },
  { code: "11620", name: "서울 관악구" },
  { code: "11650", name: "서울 서초구" },
  { code: "11680", name: "서울 강남구" },
  { code: "11710", name: "서울 송파구" },
  { code: "11740", name: "서울 강동구" },
  { code: "41135", name: "경기 성남시 분당구" },
  { code: "41290", name: "경기 과천시" },
  { code: "41210", name: "경기 광명시" },
  { code: "41450", name: "경기 하남시" },
  { code: "41465", name: "경기 용인시 수지구" },
];

export function regionName(code: string): string {
  return REGIONS.find((r) => r.code === code)?.name ?? `지역 ${code}`;
}

export const isRegionCode = (code: string) => /^\d{5}$/.test(code);

/** 서울 25개 구 */
export const SEOUL_GU: Region[] = REGIONS.filter((r) => r.code.startsWith("11"));
