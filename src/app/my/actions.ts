"use server";

import { and, eq } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { after } from "next/server";
import { isRegionCode, regionName } from "@/config/regions";
import { getDb, schema } from "@/db";
import { fillMissingHouseholds } from "@/lib/households";
import { hasServiceKey } from "@/lib/my-queries";
import { type ComplexCandidate, monthsLoaded, searchComplexes, syncRegion } from "@/lib/trades";

/** 검색 전에 최소한 받아 둘 기간 (단지 이름 후보를 만들 데이터) */
const SEARCH_MONTHS = 12;

export type SearchState = {
  lawdCd?: string;
  query?: string;
  candidates?: ComplexCandidate[];
  error?: string;
  loadedNote?: string;
};

export async function searchAction(_prev: SearchState, form: FormData): Promise<SearchState> {
  const lawdCd = String(form.get("lawdCd") ?? "").trim();
  const query = String(form.get("query") ?? "").trim();
  if (!isRegionCode(lawdCd)) return { error: "시군구 코드는 숫자 5자리입니다 (예: 11680)." };
  if (!hasServiceKey()) return { lawdCd, query, error: "공공데이터포털 인증키(.env의 DATA_GO_KR_SERVICE_KEY)가 없습니다." };

  let loadedNote: string | undefined;
  if (monthsLoaded(lawdCd) < SEARCH_MONTHS) {
    const r = await syncRegion(lawdCd, SEARCH_MONTHS);
    if (r.error && r.months === 0) return { lawdCd, query, error: `실거래가를 받아오지 못했습니다: ${r.error}` };
    loadedNote = `${regionName(lawdCd)} 최근 ${SEARCH_MONTHS}개월 거래 ${r.trades.toLocaleString("ko-KR")}건을 받았습니다.`;
  }
  const candidates = searchComplexes(lawdCd, query);
  return {
    lawdCd,
    query,
    candidates,
    loadedNote,
    error: candidates.length ? undefined : "일치하는 단지가 없습니다. 이름을 줄여서(예: '래미안') 다시 검색해 보세요.",
  };
}

const cleanUrl = (v: FormDataEntryValue | null): string | null => {
  const s = String(v ?? "").trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
};

export type AddResult = { ok: boolean; aptName?: string; existed?: boolean };

export async function addComplexAction(form: FormData): Promise<AddResult> {
  const lawdCd = String(form.get("lawdCd") ?? "");
  const aptName = String(form.get("aptName") ?? "").trim();
  if (!isRegionCode(lawdCd) || !aptName) return { ok: false };
  const aptSeq = String(form.get("aptSeq") ?? "") || null;
  const umdName = String(form.get("umdName") ?? "");
  const jibun = String(form.get("jibun") ?? "");

  const db = getDb();
  const t = schema.myComplexes;
  const exists = db
    .select({ id: t.id })
    .from(t)
    .where(aptSeq ? and(eq(t.lawdCd, lawdCd), eq(t.aptSeq, aptSeq)) : and(eq(t.lawdCd, lawdCd), eq(t.aptName, aptName), eq(t.umdName, umdName), eq(t.jibun, jibun)))
    .get();
  const id =
    exists?.id ??
    db.insert(t).values({ lawdCd, regionName: regionName(lawdCd), aptSeq, aptName, umdName, jibun }).returning({ id: t.id }).get().id;
  // 응답을 보낸 뒤: 세대수(K-apt, 활용신청 된 경우만) 찾고, 10년치를 이어서 받음 (이미 받은 달은 건너뜀)
  after(async () => {
    for (const r of await fillMissingHouseholds(id)) console.log(`[households] ${r.aptName}: ${r.households ?? "-"} (${r.note})`);
    const r = await syncRegion(lawdCd);
    if (r.error) console.warn(`[trades] ${lawdCd}: ${r.error}`);
  });
  revalidatePath("/");
  refresh();
  return { ok: true, aptName, existed: Boolean(exists) };
}

export async function removeComplexAction(form: FormData) {
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  getDb().delete(schema.myComplexes).where(eq(schema.myComplexes.id, id)).run();
  revalidatePath("/");
  refresh();
}

export async function updateListingAction(form: FormData) {
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  getDb()
    .update(schema.myComplexes)
    .set({ listingUrl: cleanUrl(form.get("listingUrl")) })
    .where(eq(schema.myComplexes.id, id))
    .run();
  refresh();
}

/** 세대수 직접 입력. 비우면 다음 갱신 때 K-apt에서 다시 찾음 */
export async function updateHouseholdsAction(form: FormData) {
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  const n = parseInt(String(form.get("households") ?? "").replace(/[,\s]/g, ""), 10);
  const valid = Number.isFinite(n) && n > 0 && n < 100000;
  getDb()
    .update(schema.myComplexes)
    .set(valid ? { households: n, householdsSource: "manual" } : { households: null, householdsSource: null })
    .where(eq(schema.myComplexes.id, id))
    .run();
  if (!valid) after(() => fillMissingHouseholds(id));
  revalidatePath("/");
  refresh();
}
