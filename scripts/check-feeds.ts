/**
 * 1단계: RSS 피드 검증 스크립트
 *
 *   npm run check:feeds            # enabled 피드만 검사
 *   npm run check:feeds -- --all   # 비활성 피드까지 전부 검사
 *   npm run check:feeds -- --verbose  # 피드마다 기사 3건 샘플 출력
 *
 * 각 피드에 대해: HTTP 상태, 인코딩, 기사 수, 최신 기사 시각,
 * 제목/링크/요약/날짜 필드가 채워진 비율을 보여줍니다. DB 저장은 하지 않습니다.
 */
import Parser from "rss-parser";
import { FEEDS, FEED_USER_AGENT, type FeedConfig } from "../src/config/feeds";

const args = process.argv.slice(2);
const includeAll = args.includes("--all");
const verbose = args.includes("--verbose");
const TIMEOUT_MS = 15_000;

const parser = new Parser();

type Result = {
  feed: FeedConfig;
  ok: boolean;
  status?: number;
  encoding?: string;
  items?: number;
  latest?: Date;
  fill?: { title: number; link: number; summary: number; date: number };
  samples?: { title: string; link: string; summary: string; date: string }[];
  links?: string[];
  error?: string;
  ms: number;
};

/** 응답을 받아 XML 선언/헤더의 인코딩(UTF-8, EUC-KR 등)에 맞게 디코딩 */
async function fetchXml(url: string): Promise<{ status: number; xml: string; encoding: string }> {
  const res = await fetch(url, {
    headers: { "User-Agent": FEED_USER_AGENT, Accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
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

const pct = (n: number, total: number) => (total === 0 ? 0 : Math.round((n / total) * 100));

async function checkFeed(feed: FeedConfig): Promise<Result> {
  const start = Date.now();
  try {
    const { status, xml, encoding } = await fetchXml(feed.url);
    if (status !== 200) {
      return { feed, ok: false, status, error: `HTTP ${status}`, ms: Date.now() - start };
    }
    if (!xml.trimStart().startsWith("<?xml") && !xml.includes("<rss")) {
      return { feed, ok: false, status, error: "XML이 아닌 응답 (봇 차단 페이지일 수 있음)", ms: Date.now() - start };
    }
    const parsed = await parser.parseString(xml);
    const items = parsed.items ?? [];
    const dates = items.map((i) => (i.isoDate ? new Date(i.isoDate) : null)).filter((d): d is Date => !!d);
    const latest = dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : undefined;
    const summaryOf = (i: Parser.Item) => (i.contentSnippet ?? i.content ?? "").trim();

    return {
      feed,
      ok: items.length > 0,
      status,
      encoding,
      items: items.length,
      latest,
      fill: {
        title: pct(items.filter((i) => i.title?.trim()).length, items.length),
        link: pct(items.filter((i) => i.link?.trim()).length, items.length),
        summary: pct(items.filter((i) => summaryOf(i)).length, items.length),
        date: pct(dates.length, items.length),
      },
      samples: items.slice(0, 3).map((i) => ({
        title: i.title ?? "",
        link: i.link ?? "",
        summary: summaryOf(i).slice(0, 80),
        date: i.isoDate ?? "",
      })),
      links: items.map((i) => i.link ?? "").filter(Boolean),
      error: items.length === 0 ? "기사 0건" : undefined,
      ms: Date.now() - start,
    };
  } catch (e) {
    const cause = e instanceof Error && e.cause instanceof Error ? ` (${e.cause.message})` : "";
    const msg = e instanceof Error ? (e.name === "TimeoutError" ? `시간 초과 (${TIMEOUT_MS / 1000}s)` : e.message + cause) : String(e);
    return { feed, ok: false, error: msg, ms: Date.now() - start };
  }
}

function ago(d?: Date) {
  if (!d) return "-";
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  return min < 60 ? `${min}분 전` : `${Math.round(min / 60)}시간 전`;
}

async function main() {
  const targets = FEEDS.filter((f) => includeAll || f.enabled);
  console.log(`\n🔎 RSS 피드 ${targets.length}개 검사 중...${includeAll ? " (--all)" : ""}\n`);

  const results = await Promise.all(targets.map(checkFeed));

  for (const r of results) {
    const head = `${r.ok ? "✅" : "❌"} [${r.feed.source}] ${r.feed.label}  (${r.feed.id})`;
    console.log(head);
    console.log(`   ${r.feed.url}`);
    if (!r.ok) {
      console.log(`   오류: ${r.error}  ·  ${r.ms}ms\n`);
      continue;
    }
    console.log(
      `   기사 ${r.items}건 · 최신 ${ago(r.latest)} · ${r.encoding} · ${r.ms}ms`,
    );
    console.log(
      `   필드 채움률  제목 ${r.fill!.title}%  링크 ${r.fill!.link}%  요약 ${r.fill!.summary}%  날짜 ${r.fill!.date}%`,
    );
    if (verbose) {
      for (const s of r.samples!) {
        console.log(`   • ${s.title}`);
        console.log(`     ${s.summary}${s.summary ? "…" : ""}`);
        console.log(`     ${s.link}  (${s.date})`);
      }
    }
    console.log();
  }

  // 여러 피드에 같은 기사가 중복되는지 (2단계에서 링크 기준 중복 제거 필요 여부 확인용)
  const allLinks = results.flatMap((r) => r.links ?? []);
  const unique = new Set(allLinks).size;
  console.log(`전체 기사 ${allLinks.length}건 중 고유 링크 ${unique}건 (피드 간 중복 ${allLinks.length - unique}건)`);
  const okCount = results.filter((r) => r.ok).length;
  console.log(`결과: ${okCount}/${results.length}개 정상`);
  process.exit(okCount === results.length ? 0 : 1);
}

main();
