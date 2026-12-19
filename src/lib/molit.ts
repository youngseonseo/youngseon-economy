/**
 * 국토교통부 아파트 매매 실거래가 상세 자료 (공공데이터포털, 무료)
 * https://www.data.go.kr/data/15126468/openapi.do
 *
 * 인증키: .env 의 DATA_GO_KR_SERVICE_KEY (공공데이터포털 "일반 인증키(Decoding)" 값)
 */

const ENDPOINT = "https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev";
const PAGE_SIZE = 1000;
const TIMEOUT_MS = 20_000;

export class MolitError extends Error {
  constructor(
    message: string,
    /** 인증키 문제·호출 한도 초과처럼 계속 시도해도 소용없는 오류 */
    public readonly fatal = false,
  ) {
    super(message);
  }
}

export type MolitTrade = {
  aptSeq: string | null;
  aptName: string;
  umdName: string;
  jibun: string;
  buildYear: number | null;
  area: number;
  floor: number | null;
  dealDate: string;
  price: number;
  cancelled: boolean;
};

export function getServiceKey(): string {
  const key = process.env.DATA_GO_KR_SERVICE_KEY?.trim();
  if (!key) {
    throw new MolitError(
      "공공데이터포털 인증키가 없습니다. .env 에 DATA_GO_KR_SERVICE_KEY=... 를 넣어 주세요.",
      true,
    );
  }
  // 포털의 "Encoding" 키를 넣었어도 동작하도록 한 번 디코딩 (아래에서 다시 인코딩됨)
  return key.includes("%") ? decodeURIComponent(key) : key;
}

const unescapeXml = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();

function tag(xml: string, name: string): string | undefined {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? unescapeXml(m[1]) : undefined;
}

/** 영문 필드명이 기본, 옛 버전 API의 한글 필드명도 받아줌 */
function field(item: string, ...names: string[]): string {
  for (const n of names) {
    const v = tag(item, n);
    if (v !== undefined) return v;
  }
  return "";
}

const toInt = (s: string) => {
  const n = parseInt(s.replace(/[,\s]/g, ""), 10);
  return Number.isFinite(n) ? n : null;
};

export function parseItem(item: string): MolitTrade | null {
  const price = toInt(field(item, "dealAmount", "거래금액"));
  const area = parseFloat(field(item, "excluUseAr", "전용면적"));
  const y = toInt(field(item, "dealYear", "년"));
  const m = toInt(field(item, "dealMonth", "월"));
  const d = toInt(field(item, "dealDay", "일"));
  const aptName = field(item, "aptNm", "아파트");
  if (!price || !Number.isFinite(area) || !y || !m || !d || !aptName) return null;

  const cancelType = field(item, "cdealType", "해제여부");
  return {
    aptSeq: field(item, "aptSeq") || null,
    aptName,
    umdName: field(item, "umdNm", "법정동"),
    jibun: field(item, "jibun", "지번"),
    buildYear: toInt(field(item, "buildYear", "건축년도")),
    area: Math.round(area * 100) / 100,
    floor: toInt(field(item, "floor", "층")),
    dealDate: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    price,
    cancelled: cancelType.toUpperCase() === "O",
  };
}

/** 응답이 오류면 MolitError, 아니면 { items, totalCount } */
export function parseResponse(xml: string): { items: string[]; totalCount: number } {
  // 공공데이터포털 게이트웨이 오류 (인증키 미등록, 한도 초과 등)
  const authMsg = tag(xml, "returnAuthMsg");
  if (authMsg) {
    const code = tag(xml, "returnReasonCode") ?? "";
    const fatal = /KEY|LIMIT|REGISTERED|EXCEED/i.test(authMsg) || ["12", "20", "22", "30", "31", "32"].includes(code);
    throw new MolitError(`공공데이터포털 오류 ${code}: ${authMsg}`, fatal);
  }
  const resultCode = tag(xml, "resultCode");
  if (resultCode && !["00", "000"].includes(resultCode)) {
    if (resultCode === "03") return { items: [], totalCount: 0 }; // NODATA
    throw new MolitError(`실거래가 API 오류 ${resultCode}: ${tag(xml, "resultMsg") ?? ""}`, resultCode === "30");
  }
  if (!xml.includes("<response")) {
    throw new MolitError(`알 수 없는 응답: ${xml.slice(0, 200)}`);
  }
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return { items, totalCount: toInt(tag(xml, "totalCount") ?? "") ?? items.length };
}

async function fetchPage(lawdCd: string, dealYmd: string, pageNo: number): Promise<string> {
  const params = new URLSearchParams({
    serviceKey: getServiceKey(),
    LAWD_CD: lawdCd,
    DEAL_YMD: dealYmd,
    pageNo: String(pageNo),
    numOfRows: String(PAGE_SIZE),
  });
  const res = await fetch(`${ENDPOINT}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await res.text();
  if (!res.ok && !text.includes("<")) {
    throw new MolitError(`HTTP ${res.status}: ${text.slice(0, 200)}`, res.status === 401 || res.status === 403);
  }
  return text;
}

/** 한 지역·한 달치 거래 전부 (페이지 넘기며) */
export async function fetchMonth(lawdCd: string, dealYmd: string): Promise<MolitTrade[]> {
  const trades: MolitTrade[] = [];
  for (let page = 1; page <= 20; page++) {
    const { items, totalCount } = parseResponse(await fetchPage(lawdCd, dealYmd, page));
    for (const it of items) {
      const t = parseItem(it);
      if (t) trades.push(t);
    }
    if (page * PAGE_SIZE >= totalCount || items.length === 0) break;
  }
  return trades;
}

/** 응답 원문 확인용 (npm run trades:sync -- --raw) */
export async function fetchRaw(lawdCd: string, dealYmd: string): Promise<string> {
  return fetchPage(lawdCd, dealYmd, 1);
}
