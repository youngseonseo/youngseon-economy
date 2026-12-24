/**
 * 공동주택관리정보시스템(K-apt) 공공 API: 단지코드 찾기 + 세대수
 * - 단지 목록: 국토교통부_공동주택 단지 목록제공 서비스 (https://www.data.go.kr/data/15057332/openapi.do)
 * - 기본 정보: 국토교통부_공동주택 기본 정보제공 서비스 (https://www.data.go.kr/data/15058453/openapi.do)
 * 실거래가와 같은 인증키를 쓰지만, 두 API 모두 공공데이터포털에서 각각 활용신청해야 함.
 *
 * 응답 필드 이름은 `npm run trades -- --kapt-raw 11380` 으로 확인.
 */
import { getServiceKey, MolitError } from "./molit";

const LIST_URL = "https://apis.data.go.kr/1613000/AptListService4/getSigunguAptList4";
const BASIS_URL = "https://apis.data.go.kr/1613000/AptBasisInfoServiceV6/getAphusBassInfoV6";
const TIMEOUT_MS = 20_000;

type Json = Record<string, unknown>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 게이트웨이 일시 오류(HTTP 에러 04 등)는 잠깐 쉬었다가 최대 3번 다시 시도 */
async function call(url: string, params: Record<string, string>): Promise<Json> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await callOnce(url, params);
    } catch (e) {
      if (e instanceof MolitError && !e.fatal && attempt < 3) {
        await sleep(2000 * attempt);
        continue;
      }
      throw e;
    }
  }
}

async function callOnce(url: string, params: Record<string, string>): Promise<Json> {
  const res = await fetch(`${url}?${new URLSearchParams({ serviceKey: getServiceKey(), ...params })}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  if (/SERVICE_KEY_IS_NOT_REGISTERED|등록되지 않은 서비스키/.test(text)) {
    throw new MolitError("이 인증키로 K-apt 단지 API를 쓸 수 없습니다 (공공데이터포털에서 활용신청 필요).", true);
  }
  if (/LIMITED_NUMBER_OF_SERVICE_REQUESTS/.test(text)) throw new MolitError("K-apt API 일일 호출 한도 초과", true);
  let data: Json;
  try {
    data = JSON.parse(text) as Json;
  } catch {
    throw new MolitError(`K-apt API 응답을 읽지 못했습니다 (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }
  // 게이트웨이 오류는 HTTP 200 + OpenAPI_ServiceResponse 로 옴 (예: 04 HTTP 에러)
  const gw = (data.OpenAPI_ServiceResponse as Json | undefined)?.cmmMsgHeader as Json | undefined;
  if (gw) throw new MolitError(`K-apt API 오류 ${String(gw.returnReasonCode ?? "")}: ${String(gw.returnAuthMsg ?? gw.errMsg ?? "")}`);
  const header = ((data.response as Json | undefined)?.header ?? {}) as Json;
  if (header.resultCode && !["00", "000"].includes(String(header.resultCode))) {
    if (String(header.resultCode) === "03") return { response: { body: { items: [] } } };
    throw new MolitError(`K-apt API 오류 ${String(header.resultCode)}: ${String(header.resultMsg ?? "")}`);
  }
  return data;
}

/** 응답 모양이 버전마다 조금씩 달라서 body.items / items.item / 단건 객체를 모두 배열로 */
function items(data: Json): Json[] {
  const body = ((data.response as Json | undefined)?.body ?? data.body ?? data) as Json;
  let it: unknown = body.items ?? body.item;
  if (it && typeof it === "object" && !Array.isArray(it) && "item" in (it as Json)) it = (it as Json).item;
  if (Array.isArray(it)) return it as Json[];
  return it && typeof it === "object" ? [it as Json] : [];
}

const str = (o: Json, ...keys: string[]) => {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null && String(o[k]).trim()) return String(o[k]).trim();
  return "";
};

export type KaptComplex = { kaptCode: string; kaptName: string; address: string };

/** 시군구의 K-apt 가입 단지 전부 */
export async function listSigunguComplexes(sigunguCode: string): Promise<KaptComplex[]> {
  const out: KaptComplex[] = [];
  for (let page = 1; page <= 10; page++) {
    const data = await call(LIST_URL, { sigunguCode, pageNo: String(page), numOfRows: "1000" });
    const rows = items(data);
    for (const r of rows) {
      const kaptCode = str(r, "kaptCode");
      if (!kaptCode) continue;
      out.push({ kaptCode, kaptName: str(r, "kaptName"), address: [str(r, "as1"), str(r, "as2"), str(r, "as3"), str(r, "as4")].join(" ") });
    }
    if (rows.length < 1000) break;
  }
  return out;
}

/** 이름 비교용: 공백·괄호·"아파트"·영문 대소문자 차이 제거 */
export const normalizeName = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/아파트|apt/g, "")
    .replace(/[\s\-·.,&]/g, "");

/** 실거래 단지명 + 법정동으로 K-apt 단지 하나 고르기. 확신 없으면 null */
export function matchComplex(list: KaptComplex[], aptName: string, umdName: string): KaptComplex | null {
  const want = normalizeName(aptName);
  if (!want) return null;
  const inDong = (c: KaptComplex) => !umdName || c.address.includes(umdName);
  const exact = list.filter((c) => normalizeName(c.kaptName) === want);
  const exactDong = exact.filter(inDong);
  if (exactDong.length === 1) return exactDong[0];
  if (exact.length === 1) return exact[0];
  const partial = list.filter((c) => {
    const n = normalizeName(c.kaptName);
    return n && (n.includes(want) || want.includes(n)) && inDong(c);
  });
  return partial.length === 1 ? partial[0] : null;
}

export type KaptBasis = { kaptCode: string; kaptName: string; address: string; households: number | null };

/** 단지 기본 정보 (주소·세대수) */
export async function fetchBasis(kaptCode: string): Promise<KaptBasis | null> {
  const data = await call(BASIS_URL, { kaptCode });
  const [it] = items(data);
  if (!it) return null;
  const n = parseInt(str(it, "kaptdaCnt", "hoCnt").replace(/,/g, ""), 10);
  return {
    kaptCode,
    kaptName: str(it, "kaptName"),
    address: str(it, "kaptAddr"),
    households: Number.isFinite(n) && n > 0 ? n : null,
  };
}

/** 주소에 "동 지번"이 들어 있는지 (1276 이 12760 에 걸리지 않게 경계 확인) */
export function addressHasJibun(address: string, umdName: string, jibun: string): boolean {
  if (!jibun || !umdName) return false;
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${esc(umdName)}\\s+${esc(jibun)}(?!\\d)(?!-\\d)`).test(address);
}

/** 이름이 달라 못 찾았을 때: 같은 동 단지들의 주소(지번)를 하나씩 확인. 최대 maxCalls 번 호출 */
export async function findByJibun(
  list: KaptComplex[],
  umdName: string,
  jibun: string,
  maxCalls = 40,
): Promise<KaptBasis | null> {
  if (!jibun) return null;
  const inDong = list.filter((c) => c.address.includes(umdName)).slice(0, maxCalls);
  for (const c of inDong) {
    const b = await fetchBasis(c.kaptCode);
    if (b && addressHasJibun(b.address, umdName, jibun)) return b;
  }
  return null;
}

/** 원문 확인용 */
export async function rawList(sigunguCode: string) {
  return call(LIST_URL, { sigunguCode, pageNo: "1", numOfRows: "3" });
}
export async function rawBasis(kaptCode: string) {
  return call(BASIS_URL, { kaptCode });
}
