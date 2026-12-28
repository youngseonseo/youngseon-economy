import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

/**
 * 로고 아이콘 그림: 검은 바탕에 Gasoek One "영" + 빨간 점 (헤더 로고와 같은 디자인).
 * 탭 아이콘, 아이폰 홈 화면 아이콘, 안드로이드 앱 아이콘이 모두 이걸 크기만 바꿔 씀.
 *
 * - rounded: 탭 아이콘처럼 모서리를 직접 둥글게 (홈 화면 아이콘은 휴대폰이 알아서 깎으므로 false)
 * - safeZone: 안드로이드 maskable 아이콘처럼 가장자리가 잘려도 되게 글자를 안쪽으로 작게
 */
export async function logoIcon(px: number, { rounded = false, safeZone = false } = {}) {
  const font = await readFile(path.join(process.cwd(), "src/app/_fonts/gasoek-one-yeong.ttf"));
  const u = px / 64; // 64px 원본 디자인 기준 배율
  const k = safeZone ? 0.75 : 1;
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
          borderRadius: rounded ? 14 * u : 0,
        }}
      >
        <div style={{ display: "flex", position: "relative", width: 64 * u * k, height: 64 * u * k, alignItems: "center", justifyContent: "center" }}>
          <span style={{ fontFamily: "Gasoek One", fontSize: 44 * u * k, color: "#ffffff", lineHeight: 1, marginTop: 2 * u * k }}>영</span>
          <div
            style={{
              position: "absolute",
              right: 7 * u * k,
              bottom: 8 * u * k,
              width: 12 * u * k,
              height: 12 * u * k,
              borderRadius: 6 * u * k,
              background: "#E24B4A",
            }}
          />
        </div>
      </div>
    ),
    { width: px, height: px, fonts: [{ name: "Gasoek One", data: font, weight: 400, style: "normal" }] },
  );
}
