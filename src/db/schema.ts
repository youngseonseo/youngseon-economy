import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** 수집한 기사. link 가 중복 제거 키 (같은 기사가 여러 피드에 있어도 1건) */
export const articles = sqliteTable(
  "articles",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    link: text("link").notNull().unique(),
    title: text("title").notNull(),
    /** RSS description (요약문). 본문 아님 */
    rssSummary: text("rss_summary").notNull().default(""),
    /** 언론사명 (예: 매일경제) */
    source: text("source").notNull(),
    /** 처음 발견된 피드 ID (src/config/feeds.ts) */
    feedId: text("feed_id").notNull(),
    /** RSS의 <category> 값 (AI 분류 참고용) */
    rssCategory: text("rss_category"),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    fetchedAt: integer("fetched_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),

    // ── 3단계 AI 처리에서 채움 ──
    section: text("section"),
    aiSummary: text("ai_summary"),
    /** null 이면 아직 AI 처리 안 됨 → 이 값으로 재호출 방지 */
    processedAt: integer("processed_at", { mode: "timestamp_ms" }),
    /** AI 처리 시도 횟수. 응답에서 계속 빠지는 기사가 무한 재시도되지 않도록 */
    aiAttempts: integer("ai_attempts").notNull().default(0),
  },
  (t) => [
    index("articles_published_idx").on(t.publishedAt),
    index("articles_section_idx").on(t.section, t.publishedAt),
    index("articles_processed_idx").on(t.processedAt),
  ],
);

/** 수집 실행 기록 (언제 몇 건 들어왔고 어떤 피드가 실패했는지) */
export const fetchRuns = sqliteTable("fetch_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }).notNull(),
  /** 무엇이 실행시켰는지: cron | manual | startup */
  trigger: text("trigger").notNull(),
  feedsOk: integer("feeds_ok").notNull(),
  feedsFailed: integer("feeds_failed").notNull(),
  itemsSeen: integer("items_seen").notNull(),
  itemsNew: integer("items_new").notNull(),
  /** 실패한 피드와 사유 (JSON 문자열) */
  errors: text("errors"),
});

export type Article = typeof articles.$inferSelect;
export type NewArticle = typeof articles.$inferInsert;

// ── MY: 관심 아파트 단지 + 실거래가 ─────────────────────────────

/**
 * 국토부 아파트 매매 실거래가 (시군구 단위로 통째로 저장 → 단지 검색에도 사용).
 * 가격 단위: 만원
 */
export const aptTrades = sqliteTable(
  "apt_trades",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** 시군구 코드 (법정동코드 앞 5자리) */
    lawdCd: text("lawd_cd").notNull(),
    /** 단지 일련번호 (API 제공 시). 없으면 이름+법정동+지번으로 구분 */
    aptSeq: text("apt_seq"),
    aptName: text("apt_name").notNull(),
    umdName: text("umd_name").notNull().default(""),
    jibun: text("jibun").notNull().default(""),
    buildYear: integer("build_year"),
    /** 전용면적 (㎡) */
    area: real("area").notNull(),
    floor: integer("floor"),
    /** 계약일 YYYY-MM-DD */
    dealDate: text("deal_date").notNull(),
    price: integer("price").notNull(),
    /** 해제(취소)된 거래 */
    cancelled: integer("cancelled", { mode: "boolean" }).notNull().default(false),
    /** 중복 방지 키 (같은 거래를 여러 번 받아도 1건) */
    dedupeKey: text("dedupe_key").notNull().unique(),
  },
  (t) => [
    index("apt_trades_complex_idx").on(t.lawdCd, t.aptName, t.dealDate),
    index("apt_trades_seq_idx").on(t.aptSeq, t.dealDate),
  ],
);

/** 어떤 지역의 어떤 달을 언제 받아왔는지 (이미 받은 과거 달은 다시 호출 안 함) */
export const tradeMonths = sqliteTable(
  "trade_months",
  {
    lawdCd: text("lawd_cd").notNull(),
    /** 계약년월 YYYYMM */
    dealYmd: text("deal_ymd").notNull(),
    fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }).notNull(),
    count: integer("count").notNull(),
  },
  (t) => [primaryKey({ columns: [t.lawdCd, t.dealYmd] })],
);

/** 내 관심 단지 */
export const myComplexes = sqliteTable("my_complexes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  lawdCd: text("lawd_cd").notNull(),
  regionName: text("region_name").notNull(),
  aptSeq: text("apt_seq"),
  aptName: text("apt_name").notNull(),
  umdName: text("umd_name").notNull().default(""),
  jibun: text("jibun").notNull().default(""),
  /** 매물 확인용 링크 (네이버 부동산 단지 페이지 등). 없으면 네이버 검색으로 연결 */
  listingUrl: text("listing_url"),
  /** 공동주택관리정보시스템(K-apt) 단지코드 */
  kaptCode: text("kapt_code"),
  /** 세대수 */
  households: integer("households"),
  /** 세대수 출처: api(K-apt) | manual(직접 입력) */
  householdsSource: text("households_source"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export type AptTrade = typeof aptTrades.$inferSelect;
export type MyComplex = typeof myComplexes.$inferSelect;

/** 서울 구별 아파트 매매가 변동률 (실거래가로 자체 계산, 하루 1번 갱신) */
export const districtChanges = sqliteTable("district_changes", {
  lawdCd: text("lawd_cd").primaryKey(),
  name: text("name").notNull(),
  /** 최근 3개월 (예: "2026-09~11") */
  recentLabel: text("recent_label").notNull(),
  /** 직전 1개월 대비 변동률 (%): 지난달 vs 그 전달 */
  mom: real("mom"),
  /** 직전 3개월 대비 변동률 (%) */
  qoq: real("qoq"),
  /** 1년 전 같은 3개월 대비 변동률 (%) */
  yoy: real("yoy"),
  /** 비교에 쓴 단지·면적 묶음 수 */
  pairsMom: integer("pairs_mom").notNull().default(0),
  pairsQoq: integer("pairs_qoq").notNull().default(0),
  pairsYoy: integer("pairs_yoy").notNull().default(0),
  /** 최근 3개월 거래 건수 */
  dealsRecent: integer("deals_recent").notNull().default(0),
  computedAt: integer("computed_at", { mode: "timestamp_ms" }).notNull(),
});

/**
 * 시군구 전체 통계 (환금성의 "구 평균" 비교 기준). MY 단지가 있는 지역만, 하루 1번 갱신.
 * 세대수 합계는 K-apt 단지별 세대수를 더한 값 (K-apt 미가입 소규모 단지는 빠짐)
 */
export const regionStats = sqliteTable("region_stats", {
  lawdCd: text("lawd_cd").primaryKey(),
  households: integer("households"),
  complexes: integer("complexes"),
  householdsFetchedAt: integer("households_fetched_at", { mode: "timestamp_ms" }),
  /** 하락장 분기 목록 JSON (예: ["2022-3","2022-4"]) */
  downturnQuarters: text("downturn_quarters").notNull().default("[]"),
  /** 하락장 고점 대비 최대 낙폭 (%) */
  downturnDepth: real("downturn_depth"),
  /** 분기별 지수를 계산한 분기 수 */
  quartersCovered: integer("quarters_covered").notNull().default(0),
  computedAt: integer("computed_at", { mode: "timestamp_ms" }).notNull(),
});

/** K-apt 단지별 세대수 캐시 (구 세대수 합계용, 조금씩 이어 받음) */
export const kaptComplexes = sqliteTable(
  "kapt_complexes",
  {
    kaptCode: text("kapt_code").primaryKey(),
    lawdCd: text("lawd_cd").notNull(),
    kaptName: text("kapt_name").notNull(),
    households: integer("households"),
    /** 기본 정보를 받아 온 시각 (null = 아직 안 받음) */
    fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }),
    listedAt: integer("listed_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("kapt_complexes_lawd_idx").on(t.lawdCd)],
);

/** 시장 지표 일별/월별 값 (src/config/indicators.ts 의 id). 월간 지표는 date 를 그 달 1일로 */
export const marketPoints = sqliteTable(
  "market_points",
  {
    indicator: text("indicator").notNull(),
    /** YYYY-MM-DD */
    date: text("date").notNull(),
    value: real("value").notNull(),
  },
  (t) => [primaryKey({ columns: [t.indicator, t.date] })],
);

/** 지표별 마지막으로 받은 시각과 오류 */
export const marketSync = sqliteTable("market_sync", {
  indicator: text("indicator").primaryKey(),
  syncedAt: integer("synced_at", { mode: "timestamp_ms" }).notNull(),
  error: text("error"),
});

/** 구글 트렌드 한국 급상승 검색어 (공식 RSS). 주요 뉴스 순위에 가산점용 */
export const trendKeywords = sqliteTable(
  "trend_keywords",
  {
    keyword: text("keyword").notNull(),
    /** "5000+" → 5000 */
    traffic: integer("traffic").notNull().default(0),
    /** 급상승이 시작된 시각 (RSS pubDate) */
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.keyword, t.startedAt] })],
);
