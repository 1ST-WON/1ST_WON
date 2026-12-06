export const AUTH_REQUIRED = "AUTH_REQUIRED";
export const UNREACHABLE = "BACKEND_UNREACHABLE";
export const BAD_RESPONSE = "BACKEND_BAD_RESPONSE";
export const DUPLICATE_LOGIN_ID = "AUTH-006";
export const NOT_FOUND = "COMMON-004";

type Problem = { code?: string; detail?: string };

/** application/problem+json 오류. 화면에는 message(detail)를 보여 주고, 분기는 code로 한다. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = "ApiError";
  }
}

export function toApiError(response: Response, body: unknown) {
  const problem: Problem = body && typeof body === "object" ? body : {};
  const guidance: Record<string, string> = {
    "COMMON-009": "잠시 후 다시 시도해 주세요.",
    "COMMON-005": "최신 상태를 다시 확인해 주세요.",
    "COMMON-006": "요청 내용과 중복 요청 키를 확인해 주세요.",
    "AUTH-006": "다른 아이디를 사용해 주세요.",
  };
  const hint = guidance[problem.code ?? ""];
  return new ApiError(
    response.status,
    problem.code ?? BAD_RESPONSE,
    [problem.detail ?? "요청을 처리하지 못했습니다.", hint]
      .filter(Boolean)
      .join(" "),
  );
}

/** 조회한 그 대상이 없거나 소속이 아니어서 숨겨진 경우(404 COMMON-004). 다른 단계가 "아직 없음"인지와는 구분한다. */
export function isNotFound(error: unknown) {
  return (
    error instanceof ApiError &&
    error.status === 404 &&
    error.code === NOT_FOUND
  );
}

export function unreachable() {
  return new ApiError(
    0,
    UNREACHABLE,
    "서버에 연결할 수 없습니다. 네트워크 상태를 확인해 주세요.",
  );
}
