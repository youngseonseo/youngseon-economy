import Parser from "rss-parser";
import { FEED_USER_AGENT } from "../config/feeds";

export const FETCH_TIMEOUT_MS = 15_000;

const parser = new Parser();

/** 응답을 받아 XML 선언/헤더의 인코딩(UTF-8, EUC-KR 등)에 맞게 디코딩 */
export async function fetchXml(url: string): Promise<{ status: number; xml: string; encoding: string }> {
  const res = await fetch(url, {
    headers: { "User-Agent": FEED_USER_AGENT, Accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const head = buf.subarray(0, 200).toString("latin1");
  const encoding =
    head.match(/encoding=["']([\w-]+)["']/i)?.[1] ??
    res.headers.get("content-type")?.match(/charset=([\w-]+)/i)?.[1] ??
    "utf-8";
  const xml = new TextDecoder(encoding.toLowerCase()).decode(buf);
  return { status: res.status, xml, encoding };
}

export async function parseXml(xml: string) {
  return parser.parseString(xml);
}

/** RSS에서 쓰는 필드만 뽑은 기사 (본문은 다루지 않음) */
export type RssItem = {
  title: string;
  link: string;
  summary: string;
  category: string | null;
  publishedAt: Date | null;
};

/** 추적 파라미터와 #해시를 제거해 같은 기사는 같은 링크가 되도록 */
export function normalizeLink(raw: string): string {
  try {
    const u = new URL(raw.trim());
    u.hash = "";
    for (const key of [...u.searchParams.keys()]) {
      if (key.startsWith("utm_")) u.searchParams.delete(key);
    }
    return u.toString();
  } catch {
    return raw.trim();
  }
}

/** 피드 하나를 받아서 RssItem 목록으로. HTTP 오류나 XML이 아니면 throw */
export async function fetchFeedItems(url: string): Promise<RssItem[]> {
  const { status, xml } = await fetchXml(url);
  if (status !== 200) throw new Error(`HTTP ${status}`);
  if (!xml.includes("<rss") && !xml.includes("<feed")) {
    throw new Error("XML이 아닌 응답 (봇 차단 페이지일 수 있음)");
  }
  const parsed = await parseXml(xml);
  return (parsed.items ?? [])
    .filter((i) => i.title?.trim() && i.link?.trim())
    .map((i) => ({
      title: i.title!.trim(),
      link: normalizeLink(i.link!),
      summary: (i.contentSnippet ?? i.content ?? "").replace(/\s+/g, " ").trim(),
      category: i.categories?.[0]?.toString().trim() || null,
      publishedAt: i.isoDate ? new Date(i.isoDate) : null,
    }));
}

export function describeError(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  if (e.name === "TimeoutError") return `시간 초과 (${FETCH_TIMEOUT_MS / 1000}s)`;
  const cause = e.cause instanceof Error ? ` (${e.cause.message})` : "";
  return e.message + cause;
}
