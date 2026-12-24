import type { IndicatorView } from "@/lib/market";

/** 억원 → "+1.2조원" / "−3,400억원" */
export function formatEokSigned(eok: number): string {
  const sign = eok > 0 ? "+" : eok < 0 ? "−" : "";
  const a = Math.abs(eok);
  return a >= 10000 ? `${sign}${(a / 10000).toFixed(1)}조원` : `${sign}${Math.round(a).toLocaleString("ko-KR")}억원`;
}

const num = (v: number, digits: number) =>
  v.toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** 지표 값 표시 */
export function formatValue(v: Pick<IndicatorView, "display" | "unit">, value: number): string {
  switch (v.display) {
    case "index":
      return v.unit === "원" ? `${num(value, 1)}원` : v.unit === "달러" ? `$${num(value, 2)}` : num(value, 2);
    case "rate":
      return v.unit === "%p" ? `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(2)}%p` : `${value.toFixed(2)}%`;
    case "yoy":
      return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(1)}%`;
    case "sum20":
      return formatEokSigned(value);
  }
}

/** 등락 크기 (화살표·색은 화면에서) */
export function formatChange(display: IndicatorView["display"], change: number): string {
  const a = Math.abs(change);
  return display === "index" ? `${a.toFixed(2)}%` : `${a.toFixed(2)}%p`;
}
