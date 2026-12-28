import { logoIcon } from "../../_brand/logo-icon";

// 웹앱 manifest용 아이콘 (안드로이드 홈 화면·앱 전환 화면)
const ICONS = {
  "192.png": { px: 192, safeZone: false },
  "512.png": { px: 512, safeZone: false },
  "maskable-512.png": { px: 512, safeZone: true },
} as const;

export function generateStaticParams() {
  return Object.keys(ICONS).map((name) => ({ name }));
}

export async function GET(_req: Request, ctx: RouteContext<"/app-icon/[name]">) {
  const { name } = await ctx.params;
  const icon = ICONS[name as keyof typeof ICONS];
  if (!icon) return new Response("Not found", { status: 404 });
  return logoIcon(icon.px, { safeZone: icon.safeZone });
}
