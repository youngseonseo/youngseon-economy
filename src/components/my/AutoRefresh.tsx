"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** 10년치를 받는 동안 몇 초마다 화면을 새로 그림 */
export function AutoRefresh({ everyMs = 5000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(id);
  }, [router, everyMs]);
  return null;
}
