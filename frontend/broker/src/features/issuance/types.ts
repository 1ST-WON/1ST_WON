export type ActionResult = { ok: true } | { ok: false; message: string };

// SEC-024 발행 요청 (KoSTO 모의)
export type IssuanceRequestStatus =
  "RECEIVED" | "PROCESSING" | "COMPLETED" | "FAILED";

export const ISSUANCE_STATUS_LABELS: Record<IssuanceRequestStatus, string> = {
  RECEIVED: "접수",
  PROCESSING: "처리 중",
  COMPLETED: "완료",
  FAILED: "실패",
};

export interface IssuanceEvent {
  at: string;
  status: IssuanceRequestStatus;
  actor: string;
  note?: string;
}

export interface IssuanceRequest {
  requestId: string;
  idempotencyKey: string;
  units: string;
  status: IssuanceRequestStatus;
  requestedBy: string;
  requestedAt: string;
  failureReason?: string;
  events: IssuanceEvent[];
}

// SEC-025 전자등록·보유 반영 확인 (예탁결제원 모의)
export type RegistrationStatus = "AWAITING" | "REFLECTED" | "ON_HOLD";

export const REGISTRATION_STATUS_LABELS: Record<RegistrationStatus, string> = {
  AWAITING: "예탁원 결과 대기",
  REFLECTED: "보유 반영 완료",
  ON_HOLD: "불일치 · 보류",
};

/** 증권사 고객계좌부의 투자자별 보유 수량 */
export interface HoldingEntry {
  investorId: string;
  investorName: string;
  units: string;
}

export interface DepositoryResult {
  referenceNo: string;
  registeredUnits: string;
  receivedAt: string;
  matched: boolean;
}

export interface StaffNotification {
  at: string;
  to: string;
  message: string;
}

export interface Registration {
  status: RegistrationStatus;
  ledger: HoldingEntry[];
  results: DepositoryResult[];
  reflectedAt?: string;
  notifications: StaffNotification[];
}

export interface IssuanceRecord {
  applicationId: string;
  requests: IssuanceRequest[];
  registration?: Registration;
}
