/**
 * 주요 뉴스: 같은 사건을 다룬 기사를 제목으로 묶고, 몇 곳의 언론사가 보도했는지 + 급상승 검색어로 순위
 *
 * 묶는 방법: 제목을 2글자 조각(바이그램)으로 나눠 TF-IDF 코사인 유사도.
 *  한국어는 조사가 붙어 단어 단위 비교가 어려워 글자 조각이 더 잘 맞음.
 *  흔한 조각("경제", "정부")은 IDF로 가중치가 낮아져 고유명사·숫자가 유사도를 좌우함
 * 점수 = 보도 언론사 수 + 급상승 검색어 포함 1.5 + 최신일수록 최대 1
 */

/** 이 이상 비슷하면 같은 사건 (실데이터로 조정) */
export const SIMILARITY = 0.35;
/** 묶음 구성원 평균 유사도 하한 (SIMILARITY 대비 비율) */
const MEAN_RATIO = 0.6;
/** 급상승 검색어 가산점 */
const TREND_BONUS = 1.5;

export type NewsItem = {
  id: number;
  title: string;
  link: string;
  source: string;
  section: string | null;
  rssSummary: string;
  aiSummary: string | null;
  publishedAt: Date | null;
};

export type TopCluster<T extends NewsItem = NewsItem> = {
  lead: T;
  /** 대표 기사 말고 다른 언론사 보도 (언론사당 1건) */
  others: T[];
  sources: string[];
  trend: { keyword: string; traffic: number } | null;
  score: number;
};

/** 화면 대상이 아닌 짧은 공지성 기사 */
const NOISE = /^\s*[[(〔【]?\s*(인사|부고|포토|게시판|부음|알림|사진|오늘의\s*운세|날씨|표|그래픽|모집)\s*[\])〕】]/;

/** 말머리([속보] 등)·따옴표·기호 제거 */
export function normalizeTitle(title: string): string {
  return title
    .replace(/[[〔【(<]\s*(속보|단독|종합|1보|2보|상보|영상|르포|인터뷰|사설|칼럼|기고|시론|팩트체크|이슈\s*분석|\d+보)[^\])〕】>]*[\])〕】>]/g, " ")
    .replace(/[“”"'‘’`·…∼~!?,.:;|/\\[\](){}<>〈〉《》「」『』【】〔〕=+*#@^&%-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function bigrams(text: string): string[] {
  const out: string[] = [];
  for (const word of text.split(" ")) {
    if (word.length === 1) continue;
    for (let i = 0; i < word.length - 1; i++) out.push(word.slice(i, i + 2));
  }
  return out;
}

type Vec = Map<string, number>;

function tfidf(docs: string[][]): Vec[] {
  const df = new Map<string, number>();
  for (const d of docs) for (const g of new Set(d)) df.set(g, (df.get(g) ?? 0) + 1);
  const n = docs.length;
  return docs.map((d) => {
    const tf = new Map<string, number>();
    for (const g of d) tf.set(g, (tf.get(g) ?? 0) + 1);
    const v: Vec = new Map();
    let norm = 0;
    for (const [g, c] of tf) {
      const w = c * Math.log((n + 1) / (df.get(g)! + 0.5));
      v.set(g, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [g, w] of v) v.set(g, w / norm);
    return v;
  });
}

function cosine(a: Vec, b: Vec): number {
  const [s, l] = a.size < b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [g, w] of s) {
    const o = l.get(g);
    if (o) dot += w * o;
  }
  return dot;
}

/** 제목 띄어쓰기를 없앤 문자열에 검색어가 들어 있는지. 2글자 검색어는 단어 단위로만 (물류 ⊂ 물류센터는 허용, 대물류 X) */
function matchesKeyword(title: string, keyword: string): boolean {
  const k = keyword.toLowerCase().replace(/\s+/g, "");
  if (k.length < 2) return false;
  const t = normalizeTitle(title);
  if (k.length >= 3) return t.replace(/\s+/g, "").includes(k);
  return t.split(" ").some((w) => w.startsWith(k));
}

/**
 * 기사들을 사건별로 묶어 점수순 정렬
 * @param items 최근 기사 (섹션 필터는 호출하는 쪽에서)
 * @param trends 최근 급상승 검색어
 * @param windowMs 최신성 점수 기준 기간
 */
export function rankTopNews<T extends NewsItem>(
  items: T[],
  trends: { keyword: string; traffic: number }[],
  now: number,
  windowMs: number,
): TopCluster<T>[] {
  const docs = items.filter((a) => !NOISE.test(a.title));
  const vecs = tfidf(docs.map((a) => bigrams(normalizeTitle(a.title))));

  // 최신 기사부터 차례로 기존 묶음에 넣거나 새 묶음을 만듦.
  // 넣는 조건: 구성원 중 하나와 SIMILARITY 이상 + 구성원 평균과도 어느 정도 비슷 (회사 이름 하나만 겹치는 다른 기사 방지)
  const order = docs.map((_, i) => i).sort((a, b) => (docs[b].publishedAt?.getTime() ?? 0) - (docs[a].publishedAt?.getTime() ?? 0));
  const clusters: number[][] = [];
  for (const i of order) {
    let best = -1;
    let bestSim = SIMILARITY;
    clusters.forEach((c, ci) => {
      let top = 0;
      let sum = 0;
      for (const j of c) {
        const s = cosine(vecs[i], vecs[j]);
        top = Math.max(top, s);
        sum += s;
      }
      if (top >= bestSim && sum / c.length >= SIMILARITY * MEAN_RATIO) {
        bestSim = top;
        best = ci;
      }
    });
    if (best >= 0) clusters[best].push(i);
    else clusters.push([i]);
  }

  return clusters
    .map((c) => {
      const members = c.map((i) => docs[i]);
      // 대표 기사: 다른 구성원과 가장 비슷한(중심) 기사, 같으면 요약 있는 것, 최신
      const central = c
        .map((i) => ({
          i,
          sim: c.reduce((a, j) => a + (i === j ? 0 : cosine(vecs[i], vecs[j])), 0),
          hasSummary: Boolean(docs[i].rssSummary.trim() || docs[i].aiSummary),
          t: docs[i].publishedAt?.getTime() ?? 0,
        }))
        .sort((a, b) => b.sim - a.sim || Number(b.hasSummary) - Number(a.hasSummary) || b.t - a.t)[0].i;
      const lead = docs[central];
      const seen = new Set([lead.source]);
      const others: T[] = [];
      for (const m of [...members].sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0))) {
        if (seen.has(m.source)) continue;
        seen.add(m.source);
        others.push(m);
      }
      const sources = [...seen];
      const trend =
        trends
          .filter((t) => members.some((m) => matchesKeyword(m.title, t.keyword)))
          .sort((a, b) => b.traffic - a.traffic)[0] ?? null;
      const newest = Math.max(...members.map((m) => m.publishedAt?.getTime() ?? 0));
      const fresh = Math.max(0, 1 - (now - newest) / windowMs);
      return { lead, others, sources, trend, score: sources.length + (trend ? TREND_BONUS : 0) + fresh };
    })
    .sort((a, b) => b.score - a.score);
}
