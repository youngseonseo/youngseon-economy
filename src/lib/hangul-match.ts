/**
 * 네이버 검색창처럼 "입력 중인 글자"로도 찾기 위한 한글 매칭.
 * - 자모 단위 비교: "녹버"(번 입력 중) → "녹번", "래미" → "래미안"
 * - 초성 검색: "ㄹㅁㅇ" → "래미안"
 */
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const JONG = [
  "",
  "ㄱ",
  "ㄲ",
  "ㄳ",
  "ㄴ",
  "ㄵ",
  "ㄶ",
  "ㄷ",
  "ㄹ",
  "ㄺ",
  "ㄻ",
  "ㄼ",
  "ㄽ",
  "ㄾ",
  "ㄿ",
  "ㅀ",
  "ㅁ",
  "ㅂ",
  "ㅄ",
  "ㅅ",
  "ㅆ",
  "ㅇ",
  "ㅈ",
  "ㅊ",
  "ㅋ",
  "ㅌ",
  "ㅍ",
  "ㅎ",
];
// 받침 겹자음은 입력 순서대로 풀어 씀 ("닭" 입력 중 "달ㄱ" 단계와 맞도록)
const SPLIT: Record<string, string> = {
  ㄳ: "ㄱㅅ",
  ㄵ: "ㄴㅈ",
  ㄶ: "ㄴㅎ",
  ㄺ: "ㄹㄱ",
  ㄻ: "ㄹㅁ",
  ㄼ: "ㄹㅂ",
  ㄽ: "ㄹㅅ",
  ㄾ: "ㄹㅌ",
  ㄿ: "ㄹㅍ",
  ㅀ: "ㄹㅎ",
  ㅄ: "ㅂㅅ",
};

const isSyllable = (c: string) => c >= "가" && c <= "힣";
const isConsonant = (c: string) => c >= "ㄱ" && c <= "ㅎ";

/** 글자를 자모로 풀고, 각 자모가 어느 글자의 시작인지 표시 */
function decompose(s: string): { jamo: string; starts: Set<number> } {
  let jamo = "";
  const starts = new Set<number>();
  for (const c of s.toLowerCase()) {
    starts.add(jamo.length);
    if (isSyllable(c)) {
      const i = c.charCodeAt(0) - 0xac00;
      const jong = JONG[i % 28];
      jamo +=
        CHO[Math.floor(i / 588)] +
        JUNG[Math.floor((i % 588) / 28)] +
        (SPLIT[jong] ?? jong);
    } else {
      jamo += SPLIT[c] ?? c;
    }
  }
  return { jamo, starts };
}

function chosung(s: string): string {
  let out = "";
  for (const c of s)
    out += isSyllable(c)
      ? CHO[Math.floor((c.charCodeAt(0) - 0xac00) / 588)]
      : c.toLowerCase();
  return out;
}

const strip = (s: string) => s.replace(/\s+/g, "");

/**
 * 이름이 검색어와 얼마나 맞는지 (0 = 안 맞음, 클수록 잘 맞음).
 * 3: 글자 그대로 포함, 2: 입력 중인 마지막 글자까지 자모로 맞음, 1: 초성으로 맞음
 */
export function hangulMatchScore(name: string, query: string): number {
  const n = strip(name).toLowerCase();
  const q = strip(query).toLowerCase();
  if (!q) return 0;
  if (n.includes(q)) return 3;
  if ([...q].every(isConsonant)) return chosung(n).includes(q) ? 1 : 0;
  const { jamo, starts } = decompose(n);
  const qj = decompose(q).jamo;
  for (let i = jamo.indexOf(qj); i >= 0; i = jamo.indexOf(qj, i + 1)) {
    if (starts.has(i)) return 2; // 글자 중간(받침 등)에서 시작하는 일치는 버림
  }
  return 0;
}
