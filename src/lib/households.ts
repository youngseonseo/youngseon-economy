import { and, eq, isNull, or, ne } from "drizzle-orm";
import { getDb, schema } from "../db";
import { fetchHouseholds, listSigunguComplexes, matchComplex, type KaptComplex } from "./kapt";
import { MolitError } from "./molit";

export type HouseholdsResult = { id: number; aptName: string; households?: number; note: string };

/**
 * 세대수가 비어 있는 MY 단지를 K-apt에서 찾아 채움 (직접 입력한 값은 건드리지 않음).
 * K-apt API 활용신청이 안 돼 있으면 조용히 건너뜀.
 */
export async function fillMissingHouseholds(onlyId?: number): Promise<HouseholdsResult[]> {
  const t = schema.myComplexes;
  const db = getDb();
  const rows = db
    .select()
    .from(t)
    .where(
      and(
        isNull(t.households),
        or(isNull(t.householdsSource), ne(t.householdsSource, "manual")),
        onlyId ? eq(t.id, onlyId) : undefined,
      ),
    )
    .all();
  const lists = new Map<string, KaptComplex[]>();
  const results: HouseholdsResult[] = [];
  for (const c of rows) {
    try {
      let kaptCode = c.kaptCode;
      if (!kaptCode) {
        if (!lists.has(c.lawdCd)) lists.set(c.lawdCd, await listSigunguComplexes(c.lawdCd));
        kaptCode = matchComplex(lists.get(c.lawdCd)!, c.aptName, c.umdName)?.kaptCode ?? null;
      }
      if (!kaptCode) {
        results.push({ id: c.id, aptName: c.aptName, note: "K-apt에서 같은 이름의 단지를 찾지 못함 (직접 입력 필요)" });
        continue;
      }
      const households = await fetchHouseholds(kaptCode);
      db.update(t)
        .set({ kaptCode, households, householdsSource: households ? "api" : null })
        .where(eq(t.id, c.id))
        .run();
      results.push({ id: c.id, aptName: c.aptName, households: households ?? undefined, note: households ? "K-apt" : "세대수 없음" });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      results.push({ id: c.id, aptName: c.aptName, note: msg });
      if (e instanceof MolitError && e.fatal) break;
    }
  }
  return results;
}
