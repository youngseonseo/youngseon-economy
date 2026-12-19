import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "영선 경제",
  description: "국내 경제 뉴스를 섹션별로 모아 보는 개인용 뉴스 리더",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
