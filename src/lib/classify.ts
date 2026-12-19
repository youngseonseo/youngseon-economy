import type { AiSection, FeedConfig } from "../config/feeds";

/**
 * AI 없이 규칙으로 섹션 분류.
 *  1) 언론사별 기사 주소 규칙 (예: mk.co.kr/news/stock/... → 증권)
 *  2) 경제·기업 기사 중 제목에 금융/테크 키워드가 있으면 금융/테크로 세분
 *  3) 주소로 모르면 피드의 기본 섹션 (feeds.ts의 section), 그것도 없으면 "제외"
 */

/** 매일경제 기사 주소의 분야 → 섹션 */
const MK_PATH_SECTIONS: Record<string, AiSection> = {
  economy: "경제",
  stock: "증권",
  realestate: "부동산",
  business: "기업",
  it: "테크",
  opinion: "오피니언",
  // 경제와 무관한 분야
  society: "제외",
  politics: "제외",
  world: "제외",
  culture: "제외",
  sports: "제외",
  entertain: "제외",
  game: "제외",
};

const FINANCE_KEYWORDS = /은행|금리|대출|예금|적금|보험|카드사|환율|가계부채|연체|금융|금감원|가상자산|비트코인|코인|스테이블/;
const TECH_KEYWORDS = /반도체|AI|인공지능|로봇|스마트폰|클라우드|플랫폼|통신|데이터센터|소프트웨어|게임|배터리|전기차|우주|바이오/;

function mkPathSection(link: string): AiSection | undefined {
  const m = link.match(/mk\.co\.kr\/news\/([a-z]+)\//);
  return m ? MK_PATH_SECTIONS[m[1]] : undefined;
}

export function classifyArticle(feed: Pick<FeedConfig, "section">, link: string, title: string): AiSection {
  const byPath = mkPathSection(link);
  const base = byPath ?? feed.section ?? "제외";

  // 매일경제엔 금융·테크 전용 분야가 없어서 제목으로 세분
  if (base === "경제" || base === "기업") {
    if (FINANCE_KEYWORDS.test(title)) return "금융";
    if (base === "기업" && TECH_KEYWORDS.test(title)) return "테크";
  }
  return base;
}
