import { and, eq, isNull, or, ne } from "drizzle-orm";
import { getDb, schema } from "../db";
import { fetchBasis, findByJibun, listSigunguComplexes, matchComplex, type KaptBasis, type KaptComplex } from "./kapt";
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
      let basis: KaptBasis | null = c.kaptCode ? await fetchBasis(c.kaptCode) : null;
      let how = "K-apt";
      if (!basis) {
        if (!lists.has(c.lawdCd)) lists.set(c.lawdCd, await listSigunguComplexes(c.lawdCd));
        const list = lists.get(c.lawdCd)!;
        const byName = matchComplex(list, c.aptName, c.umdName);
        if (byName) {
          basis = await fetchBasis(byName.kaptCode);
          how = "K-apt 이름 일치";
        } else {
          // 실거래 단지명과 K-apt 단지명이 다른 경우가 많아서 (예: 삼부컨비니언 = 길음삼부) 지번으로 확인
          basis = await findByJibun(list, c.umdName, c.jibun);
          how = basis ? `K-apt 지번 일치 (${basis.kaptName})` : how;
        }
      }
      if (!basis) {
        results.push({ id: c.id, aptName: c.aptName, note: "K-apt에서 단지를 찾지 못함 (직접 입력 필요)" });
        continue;
      }
      const households = basis.households;
      db.update(t)
        .set({ kaptCode: basis.kaptCode, households, householdsSource: households ? "api" : null })
        .where(eq(t.id, c.id))
        .run();
      results.push({ id: c.id, aptName: c.aptName, households: households ?? undefined, note: households ? how : "세대수 없음" });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      results.push({ id: c.id, aptName: c.aptName, note: msg });
      if (e instanceof MolitError && e.fatal) break;
    }
  }
  return results;
}
