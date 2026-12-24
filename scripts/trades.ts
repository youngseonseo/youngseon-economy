/**
 * 국토부 아파트 실거래가 받아오기 (MY 탭용)
 *
 *   npm run trades -- --raw 11680 202411   # API 원문 응답 확인 (인증키·필드 확인용, DB 저장 안 함)
 *   npm run trades -- 11680 --months 12    # 강남구 최근 12개월만 받아 저장
 *   npm run trades -- 11680                # 강남구 10년치 (이미 받은 달은 건너뜀)
 *   npm run trades                         # MY에 등록한 단지의 지역 전부 갱신
 *   npm run trades -- --search 11680 래미안 # 받아 둔 데이터에서 단지 검색
 *   npm run trades -- --kapt-raw 11380     # K-apt 단지 목록 API 원문 (활용신청 확인용)
 *   npm run trades -- --kapt-raw A10027875 # K-apt 기본 정보 API 원문
 *   npm run trades -- --households         # MY 단지 중 세대수 빈 곳을 K-apt에서 채움
 *   npm run trades -- --seoul              # 서울 25개 구 최근 16개월 받고 구별 변동률 계산
 *   npm run trades -- --seoul-compute      # 받아 둔 데이터로 구별 변동률만 다시 계산
 *   npm run trades -- --region-stats       # MY 지역의 구 세대수 합계·하락장 구간 갱신 + 환금성 출력
 *
 * DB에 쓰는 명령은 dev 서버를 끄고 실행하는 것이 안전 (실행 후 화면이 안 바뀌면 서버 재시작)
 *
 * 인증키: .env 의 DATA_GO_KR_SERVICE_KEY
 */
import { fetchRaw, MolitError } from "../src/lib/molit";
import { regionName } from "../src/config/regions";
import { computeDistrictChanges, syncSeoulDistricts } from "../src/lib/district";
import { fillMissingHouseholds } from "../src/lib/households";
import { computeLiquidity, kstToday } from "../src/lib/liquidity";
import { regionBasis, updateRegionStats } from "../src/lib/region-stats";
import { complexTrades } from "../src/lib/trades";
import { getDb, schema } from "../src/db";
import { rawBasis, rawList } from "../src/lib/kapt";
import { HISTORY_MONTHS, monthsLoaded, searchComplexes, syncMyRegions, syncRegion } from "../src/lib/trades";

try {
  process.loadEnvFile(".env");
} catch {
  // .env 없음 → 아래에서 인증키 없다는 안내가 나옴
}

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

async function main() {
  if (args.includes("--raw")) {
    const [code, ym] = args.filter((a) => /^\d+$/.test(a));
    if (!code || !ym) throw new Error("사용법: npm run trades -- --raw <시군구코드 5자리> <YYYYMM>");
    const xml = await fetchRaw(code, ym);
    console.log(xml.length > 4000 ? `${xml.slice(0, 4000)}\n... (총 ${xml.length}자)` : xml);
    return;
  }

  if (args.includes("--kapt-raw")) {
    const arg = flag("--kapt-raw") ?? "";
    const data = /^\d{5}$/.test(arg) ? await rawList(arg) : await rawBasis(arg);
    console.log(JSON.stringify(data, null, 2).slice(0, 4000));
    return;
  }

  if (args.includes("--seoul") || args.includes("--seoul-compute")) {
    if (args.includes("--seoul")) {
      await syncSeoulDistricts((gu, i) => process.stdout.write(`\r  ${i + 1}/25 ${gu}        `));
      console.log();
    }
    const rows = computeDistrictChanges().sort((a, b) => (b.yoy ?? -99) - (a.yoy ?? -99));
    console.table(
      rows.map((r) => ({
        구: r.name,
        "1년 전 대비": r.yoy === null ? "-" : `${r.yoy.toFixed(1)}%`,
        "직전 3개월 대비": r.qoq === null ? "-" : `${r.qoq.toFixed(1)}%`,
        "직전 1개월 대비": r.mom === null ? "-" : `${r.mom.toFixed(1)}%`,
        "묶음(1년/3개월/1개월)": `${r.pairsYoy}/${r.pairsQoq}/${r.pairsMom}`,
        "최근 거래": r.dealsRecent,
      })),
    );
    return;
  }

  if (args.includes("--region-stats")) {
    const mine = getDb().select().from(schema.myComplexes).all();
    const today = kstToday();
    for (const code of new Set(mine.map((c) => c.lawdCd))) {
      console.log(`\n# ${regionName(code)} (${code}) 구 세대수 합계 받는 중... (구당 1~2분)`);
      const s = await updateRegionStats(code);
      console.log(
        `K-apt 세대수 ${s.progress.fetched}/${s.progress.listed}개 단지 받음 → 구 합계 ${s.households ? `${s.households.toLocaleString("ko-KR")}세대 (${s.complexes}개 단지)` : "아직 (90% 이상 받으면 계산)"}`,
      );
      console.log("분기 지수:", s.series.map((p) => `${p.quarter}:${p.index.toFixed(0)}`).join(" "));
      console.log(`하락장 분기: ${JSON.parse(s.downturnQuarters).join(", ") || "없음"} (최대 낙폭 ${s.downturnDepth?.toFixed(1) ?? "-"}%)`);
      const basis = regionBasis(code, today);
      for (const c of mine.filter((m) => m.lawdCd === code)) {
        const trades = complexTrades(c);
        const before = computeLiquidity(trades, c.households, today, null);
        const after = computeLiquidity(trades, c.households, today, basis);
        console.log(`\n${c.aptName}: 예전 ${before.score}점 → 새 방식 ${after.score}점 (${after.label})`);
        for (const r of after.reasons) console.log(`  · ${r}`);
      }
    }
    return;
  }

  if (args.includes("--households")) {
    console.table(await fillMissingHouseholds());
    return;
  }

  if (args.includes("--search")) {
    const code = flag("--search")!;
    const q = args.slice(args.indexOf("--search") + 2).join(" ");
    console.table(searchComplexes(code, q));
    return;
  }

  const code = args.find((a) => /^\d{5}$/.test(a));
  if (code) {
    const months = Number(flag("--months") ?? HISTORY_MONTHS);
    console.log(`${regionName(code)} (${code}) 최근 ${months}개월 받는 중...`);
    const r = await syncRegion(code, months, (done, total) => process.stdout.write(`\r  ${done}/${total}개월`));
    console.log(`\n받은 달 ${r.months}개, 거래 ${r.trades}건. 저장된 달 합계 ${monthsLoaded(code)}개`);
    if (r.error) throw new Error(r.error);
    return;
  }

  const results = await syncMyRegions();
  if (!results.length) console.log("MY에 등록한 단지가 없습니다. 지역 코드를 지정해 주세요 (예: npm run trades -- 11680)");
  for (const r of results) {
    console.log(`${regionName(r.lawdCd)}: 받은 달 ${r.months}개, 거래 ${r.trades}건${r.error ? `, 오류: ${r.error}` : ""}`);
  }
}

main().catch((e) => {
  console.error(e instanceof MolitError || e instanceof Error ? `오류: ${e.message}` : e);
  process.exit(1);
});
