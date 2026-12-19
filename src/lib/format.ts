const TZ = "Asia/Seoul";

/** "12분 전", "3시간 전", 하루 넘으면 "12월 18일 14:05" */
export function timeAgo(date: Date | null, now = new Date()): string {
  if (!date) return "";
  const min = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours}시간 전`;
  return date.toLocaleString("ko-KR", {
    timeZone: TZ,
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function clock(date: Date | null): string {
  if (!date) return "-";
  return date.toLocaleString("ko-KR", {
    timeZone: TZ,
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** RSS 요약은 "..", "..." 로 잘려 오므로 말줄임표 하나로 정리 */
export function cleanSummary(text: string): string {
  return text.replace(/\s*\.{2,}\s*$/, "…").trim();
}
