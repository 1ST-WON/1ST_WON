export const AUTH_REQUIRED = "AUTH_REQUIRED";
export const UNREACHABLE = "BACKEND_UNREACHABLE";
export const BAD_RESPONSE = "BACKEND_BAD_RESPONSE";
export const DUPLICATE_LOGIN_ID = "AUTH-006";

type Problem = { code?: string; detail?: string };

/** application/problem+json 오류. 화면에는 message(detail)를 보여 주고, 분기는 code로 한다. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function toApiError(response: Response, body: unknown) {
  const problem: Problem = body && typeof body === "object" ? body : {};
  return new ApiError(
    response.status,
    problem.code ?? BAD_RESPONSE,
    problem.detail ?? "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  );
}

export function unreachable() {
  return new ApiError(
    0,
    UNREACHABLE,
    "서버에 연결할 수 없습니다. 네트워크 상태를 확인해 주세요.",
  );
}
