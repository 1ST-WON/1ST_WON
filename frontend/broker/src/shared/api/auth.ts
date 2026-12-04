import { brokerFetch } from "./client";
import { AUTH_PATHS } from "./config";

/** 로그인 응답. 본문이 봉투 없이 그대로 온다. */
export interface LoginResult {
  accessToken: string;
  expiresAt: string;
}

/** 증권사 로그인. 토큰 없이 호출하며 멱등 키 예외다. */
export function loginBroker(
  loginId: string,
  password: string,
): Promise<LoginResult> {
  return brokerFetch<LoginResult>(AUTH_PATHS.login, {
    method: "POST",
    body: { loginId, password },
    authenticated: false,
    idempotency: "exempt",
  });
}

/** 증권사 로그아웃. 응답 본문은 없다(204). 반복 호출해도 안전하므로 멱등 키 예외다. */
export function logoutBroker(): Promise<void> {
  return brokerFetch<void>(AUTH_PATHS.logout, {
    method: "POST",
    idempotency: "exempt",
  });
}
