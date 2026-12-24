/**
 * 홈 "시장 지표"에 보여줄 지표 목록. 모두 무료 공식 API (전일 종가 기준)
 *  - ECOS: 한국은행 경제통계시스템 (ECOS_API_KEY)
 *  - FRED: 미국 세인트루이스 연준 (FRED_API_KEY)
 * ECOS 코드는 StatisticItemList 로 확인한 값. 새 지표는 여기 한 줄 추가하면 됨
 */

export type IndicatorSource =
  | { kind: "ecos"; stat: string; cycle: "D" | "M"; item: string }
  | { kind: "fred"; series: string }
  /** 다른 두 지표의 차이 (같은 날짜끼리) */
  | { kind: "diff"; a: string; b: string };

export type IndicatorGroup = "stock" | "money" | "risk";

export type Indicator = {
  id: string;
  name: string;
  group: IndicatorGroup;
  source: IndicatorSource;
  /**
   * 화면 표시 방식
   *  index: 지수/가격, 등락은 % / rate: 금리 등 %, 등락은 %p
   *  yoy: 월간 수준값을 1년 전 대비 증가율로 / sum20: 최근 20거래일 합계 (억원)
   */
  display: "index" | "rate" | "yoy" | "sum20";
  unit?: string;
  /** 한 줄 설명 (타일 툴팁) */
  hint: string;
};

export const INDICATORS: Indicator[] = [
  // 주가지수
  { id: "kospi", name: "코스피", group: "stock", display: "index", source: { kind: "ecos", stat: "802Y001", cycle: "D", item: "0001000" }, hint: "한국 대형주 시장" },
  { id: "kosdaq", name: "코스닥", group: "stock", display: "index", source: { kind: "ecos", stat: "802Y001", cycle: "D", item: "0089000" }, hint: "한국 중소형·성장주 시장" },
  { id: "sp500", name: "S&P 500", group: "stock", display: "index", source: { kind: "fred", series: "SP500" }, hint: "미국 대형주 500개" },
  { id: "nasdaq", name: "나스닥", group: "stock", display: "index", source: { kind: "fred", series: "NASDAQCOM" }, hint: "미국 기술주 중심" },
  { id: "dow", name: "다우", group: "stock", display: "index", source: { kind: "fred", series: "DJIA" }, hint: "미국 전통 대형주 30개" },
  { id: "nikkei", name: "닛케이 225", group: "stock", display: "index", source: { kind: "fred", series: "NIKKEI225" }, hint: "일본 대형주" },

  // 돈의 흐름
  { id: "usdkrw", name: "원/달러", group: "money", display: "index", unit: "원", source: { kind: "ecos", stat: "731Y001", cycle: "D", item: "0000001" }, hint: "오르면(원화 약세) 외국인 자금 이탈 신호인 경우가 많음" },
  { id: "foreignKospi", name: "외국인 순매수", group: "money", display: "sum20", unit: "억원", source: { kind: "ecos", stat: "802Y001", cycle: "D", item: "0030000" }, hint: "코스피 외국인 순매수 최근 20거래일 합계. 마이너스면 외국인 돈이 빠지는 중" },
  { id: "baseRate", name: "기준금리", group: "money", display: "rate", source: { kind: "ecos", stat: "722Y001", cycle: "D", item: "0101000" }, hint: "한국은행 기준금리" },
  { id: "ktb3", name: "국고채 3년", group: "money", display: "rate", source: { kind: "ecos", stat: "817Y002", cycle: "D", item: "010200000" }, hint: "한국 시장금리 대표. 대출금리에 영향" },
  { id: "us10y", name: "미 국채 10년", group: "money", display: "rate", source: { kind: "fred", series: "DGS10" }, hint: "세계 돈의 기준 가격" },
  { id: "dollar", name: "달러지수", group: "money", display: "index", source: { kind: "fred", series: "DTWEXBGS" }, hint: "달러 강세면 신흥국에서 돈이 빠지는 경향 (연준 광의 달러지수)" },
  { id: "m2", name: "M2 통화량", group: "money", display: "yoy", source: { kind: "ecos", stat: "161Y005", cycle: "M", item: "BBHS00" }, hint: "시중에 풀린 돈, 1년 전 대비 증가율 (월간)" },

  // 경기 위축 신호
  { id: "t10y2y", name: "미 장단기 금리차", group: "risk", display: "rate", unit: "%p", source: { kind: "fred", series: "T10Y2Y" }, hint: "10년물 − 2년물. 마이너스(역전)면 과거 경기침체 전에 자주 나타남" },
  { id: "vix", name: "VIX 공포지수", group: "risk", display: "index", source: { kind: "fred", series: "VIXCLS" }, hint: "미국 증시 변동성 예상. 20 이상 불안, 30 이상 공포" },
  { id: "hy", name: "미 하이일드 스프레드", group: "risk", display: "rate", source: { kind: "fred", series: "BAMLH0A0HYM2" }, hint: "신용도 낮은 기업이 더 내는 금리. 급등하면 자금 경색" },
  { id: "corp3", name: "회사채 3년 AA-", group: "risk", display: "rate", source: { kind: "ecos", stat: "817Y002", cycle: "D", item: "010300000" }, hint: "한국 우량 회사채 금리" },
  { id: "krCredit", name: "한국 신용 스프레드", group: "risk", display: "rate", unit: "%p", source: { kind: "diff", a: "corp3", b: "ktb3" }, hint: "회사채(AA-) − 국고채 3년. 벌어지면 기업 자금 사정 악화" },
  { id: "cli", name: "경기선행지수", group: "risk", display: "index", source: { kind: "ecos", stat: "901Y067", cycle: "M", item: "I16E" }, hint: "선행지수 순환변동치 (월간). 100 아래로 계속 내려가면 몇 달 뒤 경기 둔화 신호" },
  { id: "wti", name: "WTI 유가", group: "risk", display: "index", unit: "달러", source: { kind: "fred", series: "DCOILWTICO" }, hint: "국제 유가. 급등하면 물가 부담, 급락하면 수요 위축 신호" },
];

/** 화면에 타일로 보여줄 것 (corp3 는 스프레드 계산용으로만 받음) */
export const HIDDEN_INDICATORS = new Set(["corp3"]);

export const GROUP_LABELS: Record<IndicatorGroup, string> = {
  stock: "주가지수",
  money: "돈의 흐름",
  risk: "경기 위축 신호",
};
