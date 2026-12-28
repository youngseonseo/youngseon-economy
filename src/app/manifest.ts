import type { MetadataRoute } from "next";

// 휴대폰 "홈 화면에 추가" 시 앱처럼 (주소창 없이) 열리게 하는 웹앱 정보
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "영선경제",
    short_name: "영선경제",
    description: "국내 경제 뉴스·시장 지표·관심 단지를 모아 보는 개인용 경제 앱",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [
      { src: "/app-icon/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icon/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app-icon/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
