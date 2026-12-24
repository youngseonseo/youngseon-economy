/**
 * RSS 피드 목록 — 언론사를 추가하려면 이 배열에 항목만 추가하면 됩니다.
 * enabled: false 인 피드는 수집/검증에서 제외됩니다 (`npm run check:feeds -- --all` 로 강제 검증 가능).
 *
 * 규칙: RSS의 제목/요약/링크만 사용하고, 기사 본문은 크롤링하지 않습니다.
 */

/** 섹션 탭 순서 (분류와 화면에서 공통 사용) */
export const SECTIONS = ["경제", "증권", "부동산", "금융", "오피니언", "기업", "테크", "세계"] as const;
export type Section = (typeof SECTIONS)[number];

/** 섹션 페이지 주소 (/section/stock 등) */
export const SECTION_SLUGS: Record<Section, string> = {
  경제: "economy",
  증권: "stock",
  부동산: "realestate",
  금융: "finance",
  오피니언: "opinion",
  기업: "business",
  테크: "tech",
  세계: "world",
};

/**
 * 분류 값 = 7개 섹션 + "제외".
 * "제외"는 경제와 무관한 기사(사회 사건, 연예, 스포츠 등)로, 화면에 보이지 않음.
 */
export const EXCLUDED_SECTION = "제외" as const;
export const AI_SECTIONS = [...SECTIONS, EXCLUDED_SECTION] as const;
export type AiSection = (typeof AI_SECTIONS)[number];

export type FeedConfig = {
  /** 고유 ID (DB 저장용, 바꾸지 마세요) */
  id: string;
  /** 화면에 보일 언론사명 */
  source: string;
  /** 피드 설명 (어떤 카테고리인지) */
  label: string;
  url: string;
  enabled: boolean;
  /**
   * 기사 주소로 섹션을 알 수 없을 때 쓸 기본 섹션 (예: 증권 피드 → 증권).
   * 없으면 "제외". 주소 규칙은 src/lib/classify.ts
   */
  section?: AiSection;
};

/**
 * 매일경제 RSS 목록: https://www.mk.co.kr/rss
 * (금융·오피니언·IT 전용 피드는 없음 → 전체뉴스 피드의 기사 주소로 분류)
 * 오피니언은 세계파이낸스, 세계(국제)는 세계일보에서 받음
 */
export const FEEDS: FeedConfig[] = [
  // ── 매일경제 (1차 대상) ─────────────────────────────
  { id: "mk-headline", source: "매일경제", label: "헤드라인", url: "https://www.mk.co.kr/rss/30000001/", enabled: true },
  { id: "mk-40300001", source: "매일경제", label: "전체 최신", url: "https://www.mk.co.kr/rss/40300001/", enabled: true },
  { id: "mk-50200011", source: "매일경제", label: "증권", url: "https://www.mk.co.kr/rss/50200011/", enabled: true, section: "증권" },
  { id: "mk-50300009", source: "매일경제", label: "부동산", url: "https://www.mk.co.kr/rss/50300009/", enabled: true, section: "부동산" },
  { id: "mk-30100041", source: "매일경제", label: "경제", url: "https://www.mk.co.kr/rss/30100041/", enabled: true, section: "경제" },
  { id: "mk-50100032", source: "매일경제", label: "기업·경영", url: "https://www.mk.co.kr/rss/50100032/", enabled: true, section: "기업" },

  // ── 세계파이낸스 ─────────────────────────────────────
  // 옛 주소 segyefn.com은 인증서 불일치로 접속 실패 → 현재 주소 segyebiz.com 사용
  // RSS는 이 5개뿐 (국제/세계 피드 없음)
  { id: "segyefn-finance", source: "세계파이낸스", label: "금융", url: "https://www.segyebiz.com/views/rss/finance.xml", enabled: false, section: "금융" },
  { id: "segyefn-industry", source: "세계파이낸스", label: "산업", url: "https://www.segyebiz.com/views/rss/industry.xml", enabled: false, section: "기업" },
  { id: "segyefn-property", source: "세계파이낸스", label: "부동산", url: "https://www.segyebiz.com/views/rss/property.xml", enabled: false, section: "부동산" },
  { id: "segyefn-stock", source: "세계파이낸스", label: "증권", url: "https://www.segyebiz.com/views/rss/stock.xml", enabled: false, section: "증권" },
  { id: "segyefn-opinion", source: "세계파이낸스", label: "오피니언", url: "https://www.segyebiz.com/views/rss/opinion.xml", enabled: true, section: "오피니언" },

  // ── 세계일보 (RSS 목록: https://www.segye.com/rssInfo) ─────
  { id: "segye-economy", source: "세계일보", label: "경제", url: "https://www.segye.com/Articles/RSSList/segye_economy.xml", enabled: false, section: "경제" },
  { id: "segye-international", source: "세계일보", label: "국제", url: "https://www.segye.com/Articles/RSSList/segye_international.xml", enabled: true, section: "세계" },

  // ── 주요 뉴스 "보도 수" 계산용 경제지·종합지 경제면 (2026-12 확인) ─────
  // 같은 사건을 몇 곳이 다뤘는지 세려고 여러 곳을 받음. 섹션 페이지에도 함께 나옴
  { id: "hk-economy", source: "한국경제", label: "경제", url: "https://www.hankyung.com/feed/economy", enabled: true, section: "경제" },
  { id: "hk-finance", source: "한국경제", label: "증권", url: "https://www.hankyung.com/feed/finance", enabled: true, section: "증권" },
  { id: "hk-realestate", source: "한국경제", label: "부동산", url: "https://www.hankyung.com/feed/realestate", enabled: true, section: "부동산" },
  { id: "hk-it", source: "한국경제", label: "IT", url: "https://www.hankyung.com/feed/it", enabled: true, section: "테크" },
  { id: "yna-economy", source: "연합뉴스", label: "경제", url: "https://www.yna.co.kr/rss/economy.xml", enabled: true, section: "경제" },
  { id: "yna-market", source: "연합뉴스", label: "마켓", url: "https://www.yna.co.kr/rss/market.xml", enabled: true, section: "증권" },
  { id: "chosun-economy", source: "조선일보", label: "경제", url: "https://www.chosun.com/arc/outboundfeeds/rss/category/economy/?outputType=xml", enabled: true, section: "경제" },
  { id: "donga-economy", source: "동아일보", label: "경제", url: "https://rss.donga.com/economy.xml", enabled: true, section: "경제" },
  { id: "khan-economy", source: "경향신문", label: "경제", url: "https://www.khan.co.kr/rss/rssdata/economy_news.xml", enabled: true, section: "경제" },
  { id: "newsis-economy", source: "뉴시스", label: "경제", url: "https://www.newsis.com/RSS/economy.xml", enabled: true, section: "경제" },
  { id: "edaily-economy", source: "이데일리", label: "경제", url: "http://rss.edaily.co.kr/economy_news.xml", enabled: true, section: "경제" },
  { id: "edaily-stock", source: "이데일리", label: "증권", url: "http://rss.edaily.co.kr/stock_news.xml", enabled: true, section: "증권" },
  { id: "sedaily-economy", source: "서울경제", label: "경제", url: "https://www.sedaily.com/rss/economy", enabled: true, section: "경제" },
  { id: "fnnews-economy", source: "파이낸셜뉴스", label: "경제", url: "https://www.fnnews.com/rss/r20/fn_realnews_economy.xml", enabled: true, section: "경제" },
];

/** 피드 요청 시 보내는 User-Agent. 기본 curl/node UA는 일부 언론사(매일경제)에서 403 차단됨. */
export const FEED_USER_AGENT = "youngseon-economy-rss/0.1 (personal news reader)";
