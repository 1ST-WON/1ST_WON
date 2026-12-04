import { useRouter } from "@/shared/lib/navigation";
import { useEffect } from "react";

/** 화면을 주기적으로 다시 불러온다. 청약 진행 중 현황처럼 서버 값이 계속 바뀌는 화면에서 쓴다. */
export function AutoRefresh({ intervalMs }: { intervalMs: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [router, intervalMs]);
  return null;
}
