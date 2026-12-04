/**
 * 백엔드가 준 오류 또는 호출 자체의 실패.
 * 명세: application/problem+json — type, title, status, detail, instance, code.
 * 비동기 작업의 실패는 HTTP 오류가 아니라 조회 응답의 failureCode로 온다(`failureMessageOf`).
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly instance?: string;

  constructor(
    status: number,
    code: string,
    message: string,
    instance?: string,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.instance = instance;
  }

  /** 토큰이 없거나 만료되어 다시 로그인해야 하는 경우 (401) */
  get isUnauthenticated(): boolean {
    return this.status === 401;
  }

  /** 권한 부족·계정 비활성 (403) */
  get isForbidden(): boolean {
    return this.status === 403;
  }

  /** 상태·버전 충돌, 멱등 키 본문 충돌 (409) */
  get isConflict(): boolean {
    return this.status === 409;
  }

  /** 업무 조건 미충족 (422) */
  get isRuleViolation(): boolean {
    return this.status === 422;
  }

  /** 로그인 시도 제한 (429) */
  get isRateLimited(): boolean {
    return this.status === 429;
  }

  /** 백엔드에 닿지 못했거나 일시 장애 (연결 실패, 시간 초과, 503) */
  get isUnavailable(): boolean {
    return this.status === 503;
  }
}

export const NOT_CONFIGURED = "BACKEND_NOT_CONFIGURED";
export const UNREACHABLE = "BACKEND_UNREACHABLE";
export const BAD_RESPONSE = "BACKEND_BAD_RESPONSE";

/**
 * 04_ERROR_CODE의 v2 오류 코드별 화면 문구.
 * 백엔드의 detail이 더 구체적이면 그것을 우선하고, 없을 때 이 문구를 쓴다.
 * 인증 오류로 계정 존재 여부를 알리지 않도록 AUTH 문구는 일반적으로 둔다.
 */
export const ERROR_MESSAGES: Record<string, string> = {
  "COMMON-001": "입력값을 확인해 주세요.",
  "COMMON-002": "로그인이 필요합니다.",
  "COMMON-003": "이 작업을 할 권한이 없습니다.",
  "COMMON-004": "대상을 찾을 수 없습니다.",
  "COMMON-005":
    "다른 곳에서 이미 변경되었습니다. 화면을 새로 고친 뒤 다시 시도해 주세요.",
  "COMMON-006": "같은 요청 키로 내용이 다른 요청이 이미 있습니다.",
  "COMMON-007": "현재 상태에서는 처리할 수 없습니다.",
  "COMMON-008": "처리 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.",
  "COMMON-009": "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.",
  "AUTH-001": "이미 사용 중인 로그인 ID입니다.",
  "AUTH-002": "직원 ID 또는 비밀번호가 올바르지 않습니다.",
  "AUTH-003": "사용할 수 없는 계정입니다.",
  "AUTH-004":
    "요청을 확인할 수 없습니다. 화면을 새로 고친 뒤 다시 시도해 주세요.",
  "AUTH-005": "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.",
  "OFFER-001": "모집 또는 납입 기준에 미달합니다.",
  "OFFER-002": "청약 기간이 아닙니다.",
  "OFFER-003": "청약 한도를 초과했습니다.",
  "OFFER-004": "투자설명서 버전이 일치하지 않습니다.",
  "BC-001": "블록체인 노드에 연결할 수 없습니다.",
  "BC-002": "블록체인 네트워크(체인 ID)가 설정과 다릅니다.",
  "BC-003": "운영 계정의 가스가 부족합니다.",
  "TOKEN-001": "이미 등록된 컨트랙트입니다.",
  "TOKEN-002": "컨트랙트 검증에 실패했습니다.",
  "TOKEN-003": "컨트랙트 권한이 일치하지 않습니다.",
  "IDENTITY-001": "투자자의 데모 주소가 등록되어 있지 않습니다.",
  "IDENTITY-002": "투자자가 거래 자격을 충족하지 않습니다.",
  "IDENTITY-003": "투자자 주소가 동결되어 있습니다.",
  "IDENTITY-004": "유효한 Claim이 없습니다.",
  "ISSUE-001": "발행 조건을 충족하지 않습니다.",
  "ISSUE-002": "전자등록 승인 수량이 일치하지 않습니다.",
  "ISSUE-003": "발행 명세 해시가 일치하지 않습니다.",
  "ISSUE-004": "이미 발행된 종목입니다.",
  "ISSUE-005": "Owner 승인을 검증하지 못했습니다.",
  "REDEEM-001": "미결 체결이 남아 있어 종료할 수 없습니다.",
  "REDEEM-002": "미완료 지급이 남아 있어 종료할 수 없습니다.",
  "REDEEM-003": "소각 명세가 일치하지 않습니다.",
  "TRADE-001": "같은 체결 ID로 내용이 다른 체결이 이미 있습니다.",
  "TRADE-002": "매도 가능 수량이 부족합니다.",
  "TRADE-003": "매수 가능 금액이 부족합니다.",
  "TRADE-004": "거래가 정지된 종목입니다.",
  "TRADE-005": "위임(Allowance) 한도가 부족합니다.",
  "TRADE-006": "주문 잔량을 초과했습니다.",
  "TRADE-007": "주문의 종목이 일치하지 않습니다.",
  "TRADE-008": "체결 예약을 찾을 수 없습니다.",
  "DIST-001": "분배 기준 잔고가 아직 확정되지 않았습니다.",
};

/**
 * 비동기 작업(202 접수 후 조회)의 failureCode 문구.
 * BC-004~008은 HTTP 오류가 아니라 작업 조회 응답으로만 전달된다.
 */
export const FAILURE_MESSAGES: Record<string, string> = {
  ...ERROR_MESSAGES,
  "BC-004": "트랜잭션이 실패(revert)했습니다.",
  "BC-005":
    "전송 결과를 확인할 수 없습니다. 기존 해시로 결과를 조회한 뒤 재처리해 주세요.",
  "BC-006": "체인 이벤트가 기대한 내용과 다릅니다.",
  "BC-007":
    "체인 처리는 성공했으나 DB 반영에 실패했습니다. DB 반영만 재처리해 주세요.",
  "BC-008": "계좌부와 온체인 잔고가 일치하지 않습니다.",
};

/** 비동기 작업 조회 응답의 failureCode를 화면 문구로 바꾼다. */
export function failureMessageOf(
  failureCode: string | null | undefined,
): string | null {
  if (!failureCode) return null;
  return (
    FAILURE_MESSAGES[failureCode] ??
    "처리에 실패했습니다. 담당자에게 문의해 주세요."
  );
}

/** 화면에 보여 줄 문구. 백엔드의 detail이 있으면 우선하고, 없으면 코드별 문구를 쓴다. */
export function messageOf(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.isUnavailable) return ERROR_MESSAGES["COMMON-009"];
    return (
      error.message ||
      ERROR_MESSAGES[error.code] ||
      "요청을 처리하지 못했습니다."
    );
  }
  return "처리 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.";
}
