// 팀 API 명세서 v2의 공통 계약과 연동 방식을 한곳에 모았다.
// 값이 바뀌면(백엔드 주소, 헤더 이름 등) 이 파일만 고친다.

/** 백엔드 주소. 비어 있으면 백엔드 없이 임시 저장소와 데모 로그인으로 동작한다. */
export function backendUrl(): string | null {
  const url = process.env.BACKEND_API_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

export function isBackendMode(): boolean {
  return backendUrl() !== null;
}

/**
 * 모든 업무 API의 공통 접두사. 서비스(Broker)는 호스트로 구분하므로 경로에 `/broker`가 없다.
 * 예: GET /api/v1/orders, POST /api/v1/offerings/{id}/allocation-runs
 */
export const API_PREFIX = "/api/v1";

/**
 * 인증 API 경로(API_PREFIX 뒤). 지금 구현된 Broker JWT 인증은 `/broker/auth/*`다.
 * v2 세션 설계(`/auth/login`, `/auth/logout`, `/auth/me`)로 바뀌면 이 값만 고친다.
 */
export const AUTH_PATHS = {
  login: "/broker/auth/login",
  logout: "/broker/auth/logout",
} as const;

/** 인증 헤더. 토큰은 쿠키에 보관하고 호출할 때 헤더로 붙인다. */
export const AUTH_HEADER = "Authorization";
export const AUTH_SCHEME = "Bearer";

/**
 * 멱등 키 헤더. 명세: 업무 상태를 바꾸는 POST는 Idempotency-Key가 필요하다.
 * 같은 주체·경로·키·본문이면 이전 결과를 돌려주고, 본문이 다르면 409(COMMON-006)다.
 * 로그인·가입·로그아웃만 예외다.
 */
export const IDEMPOTENCY_HEADER = "Idempotency-Key";

/** 백엔드 응답을 기다리는 최대 시간 */
export const REQUEST_TIMEOUT_MS = 10_000;
