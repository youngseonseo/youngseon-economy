import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

// 브라우저 탭 아이콘: 검은 바탕에 Gasoek One "영" + 빨간 점 (헤더 로고와 같은 디자인)
export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default async function Icon() {
  const font = await readFile(path.join(process.cwd(), "src/app/_fonts/gasoek-one-yeong.ttf"));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#18181b",
          borderRadius: 14,
          position: "relative",
        }}
      >
        <span style={{ fontFamily: "Gasoek One", fontSize: 44, color: "#ffffff", lineHeight: 1, marginTop: 2 }}>영</span>
        <div
          style={{
            position: "absolute",
            right: 7,
            bottom: 8,
            width: 12,
            height: 12,
            borderRadius: 6,
            background: "#E24B4A",
          }}
        />
      </div>
    ),
    { ...size, fonts: [{ name: "Gasoek One", data: font, weight: 400, style: "normal" }] },
  );
}
