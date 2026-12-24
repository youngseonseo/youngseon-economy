/**
 * 시장 지표 수동 갱신·확인
 *   npm run market            # ECOS·FRED 에서 받아 저장하고 현재 값·경기 신호 출력
 *   npm run market -- --show  # 받지 않고 저장된 값만 출력
 */
import { GROUP_LABELS } from "../src/config/indicators";
import { kstToday } from "../src/lib/liquidity";
import { computeSignals, getMarketViews, hasEcosKey, hasFredKey, syncMarket } from "../src/lib/market";

try {
  process.loadEnvFile(".env");
} catch {
  // .env 없음 → 키 없음으로 표시
}

async function main() {
  if (!process.argv.includes("--show")) {
    console.log(`키: ECOS ${hasEcosKey() ? "있음" : "없음"}, FRED ${hasFredKey() ? "있음" : "없음"}`);
    for (const r of await syncMarket()) {
      console.log(`  ${r.id.padEnd(13)} ${r.skipped ?? r.error ?? `${r.points}개`}`);
    }
  }
  const views = getMarketViews(kstToday());
  console.table(
    views.map((v) => ({
      묶음: GROUP_LABELS[v.group],
      지표: v.name,
      날짜: v.date ?? "-",
      값: v.value === null ? "-" : Number(v.value.toFixed(2)),
      직전대비: v.change === null ? "-" : Number(v.change.toFixed(2)),
      "1년대비": v.change1y === null ? "-" : Number(v.change1y.toFixed(2)),
      그래프점: v.spark.length,
    })),
  );
  for (const s of computeSignals(views)) console.log(`[${s.level}] ${s.name}: ${s.text}`);
}

main().catch((e) => {
  console.error("오류:", e instanceof Error ? e.message : e);
  process.exit(1);
});
