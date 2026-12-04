import { logoutBroker } from "@/shared/api/auth";
import { isBackendMode } from "@/shared/api/config";
import { SESSION_COOKIE } from "@/shared/lib/session";

export async function POST() {
  if (isBackendMode()) {
    // 백엔드 무효화에 실패해도 이 브라우저의 로그인은 끊는다.
    await logoutBroker().catch(() => undefined);
  }
  return new Response(null, {
    status: 204,
    headers: {
      "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    },
  });
}
