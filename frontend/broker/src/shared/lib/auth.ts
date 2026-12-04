import { requestSession } from "@/shared/lib/request-session";

export const SESSION_EXPIRED_MESSAGE =
  "로그인이 만료되었습니다. 다시 로그인해 주세요.";

/** 서버 액션에서 호출한다. 로그인 상태가 아니면 false. */
export async function hasValidSession(): Promise<boolean> {
  return Boolean(requestSession.getStore());
}
