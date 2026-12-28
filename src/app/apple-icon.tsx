import { logoIcon } from "./_brand/logo-icon";

// 아이폰·아이패드 "홈 화면에 추가" 아이콘 (모서리는 iOS가 깎음)
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return logoIcon(180);
}
