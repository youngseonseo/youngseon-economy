import type { Metadata } from "next";
import { Gasoek_One } from "next/font/google";
import "./globals.css";

// 로고 전용 폰트. 한글 글자는 Google이 잘게 나눠 둔 파일 중 필요한 것만 브라우저가 받음
const logoFont = Gasoek_One({
  weight: "400",
  subsets: ["latin"],
  preload: false,
  display: "swap",
  variable: "--font-gasoek",
});

export const metadata: Metadata = {
  title: "영선경제",
  description: "국내 경제 뉴스를 섹션별로 모아 보는 개인용 뉴스 리더",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${logoFont.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
