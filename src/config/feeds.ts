/**
 * RSS 피드 목록 — 언론사를 추가하려면 이 배열에 항목만 추가하면 됩니다.
 * enabled: false 인 피드는 수집/검증에서 제외됩니다 (`npm run check:feeds -- --all` 로 강제 검증 가능).
 *
 * 규칙: RSS의 제목/요약/링크만 사용하고, 기사 본문은 크롤링하지 않습니다.
 */

export type FeedConfig = {
  /** 고유 ID (DB 저장용, 바꾸지 마세요) */
  id: string;
  /** 화면에 보일 언론사명 */
  source: string;
  /** 피드 설명 (어떤 카테고리인지) */
  label: string;
  url: string;
  enabled: boolean;
};

export const FEEDS: FeedConfig[] = [
  // ── 매일경제 (1차 대상) ─────────────────────────────
  { id: "mk-headline", source: "매일경제", label: "헤드라인", url: "https://www.mk.co.kr/rss/30000001/", enabled: true },
  { id: "mk-40300001", source: "매일경제", label: "전체 최신", url: "https://www.mk.co.kr/rss/40300001/", enabled: true },
  { id: "mk-50200011", source: "매일경제", label: "증권", url: "https://www.mk.co.kr/rss/50200011/", enabled: true },
  { id: "mk-50300009", source: "매일경제", label: "부동산", url: "https://www.mk.co.kr/rss/50300009/", enabled: true },

  // ── 세계파이낸스 (다음 차례) ─────────────────────────
  { id: "segyefn-finance", source: "세계파이낸스", label: "금융", url: "https://www.segyefn.com/views/rss/finance.xml", enabled: false },
  { id: "segyefn-industry", source: "세계파이낸스", label: "산업", url: "https://www.segyefn.com/views/rss/industry.xml", enabled: false },
  { id: "segyefn-property", source: "세계파이낸스", label: "부동산", url: "https://www.segyefn.com/views/rss/property.xml", enabled: false },
  { id: "segyefn-stock", source: "세계파이낸스", label: "증권", url: "https://www.segyefn.com/views/rss/stock.xml", enabled: false },
  { id: "segyefn-opinion", source: "세계파이낸스", label: "오피니언", url: "https://www.segyefn.com/views/rss/opinion.xml", enabled: false },

  // ── 세계일보 ───────────────────────────────────────
  { id: "segye-economy", source: "세계일보", label: "경제", url: "https://www.segye.com/Articles/RSSList/segye_economy.xml", enabled: false },
];

/** 피드 요청 시 보내는 User-Agent. 기본 curl/node UA는 일부 언론사(매일경제)에서 403 차단됨. */
export const FEED_USER_AGENT = "youngseon-economy-rss/0.1 (personal news reader)";

/** 섹션 탭 순서 (3단계 AI 분류와 5단계 화면에서 공통 사용) */
export const SECTIONS = ["경제", "증권", "부동산", "금융", "오피니언", "기업", "테크"] as const;
export type Section = (typeof SECTIONS)[number];

/**
 * AI 분류에 쓰는 값 = 7개 섹션 + "제외".
 * "제외"는 경제와 무관한 기사(사회 사건, 연예, 스포츠 등)로, 화면에 보이지 않음.
 */
export const EXCLUDED_SECTION = "제외" as const;
export const AI_SECTIONS = [...SECTIONS, EXCLUDED_SECTION] as const;
export type AiSection = (typeof AI_SECTIONS)[number];
