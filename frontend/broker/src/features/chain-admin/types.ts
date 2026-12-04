import type {
  ApiLifecycleStatus,
  ApiTradingStatus,
} from "@/features/listing-support/api-status";

export type { ActionResult } from "@/features/applications/types";

/** CONTRACT_REGISTRATION (03_STATUS_CODE) */
export type RegistrationStatus = "PENDING" | "VERIFIED" | "FAILED" | "REVOKED";
export const REGISTRATION_LABELS: Record<RegistrationStatus, string> = {
  PENDING: "확인 중",
  VERIFIED: "확인 완료",
  FAILED: "확인 실패",
  REVOKED: "철회",
};

/** INVESTOR_VERIFICATION (03_STATUS_CODE) */
export type VerificationStatus =
  "PENDING" | "VERIFIED" | "REJECTED" | "EXPIRED" | "REVOKED";
export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  PENDING: "검증 대기",
  VERIFIED: "검증 완료",
  REJECTED: "검증 거절",
  EXPIRED: "기간 만료",
  REVOKED: "철회",
};

/** IDENTITY_REGISTRATION (03_STATUS_CODE) */
export type IdentityStatus =
  "PENDING" | "REGISTERED" | "VERIFIED" | "FAILED" | "REVOKED";
export const IDENTITY_LABELS: Record<IdentityStatus, string> = {
  PENDING: "등록 중",
  REGISTERED: "등록 완료",
  VERIFIED: "자격 확인",
  FAILED: "등록 실패",
  REVOKED: "철회",
};

/** CHAIN_OPERATION (03_STATUS_CODE) */
export type OperationStatus =
  | "PENDING"
  | "PROCESSING"
  | "WAITING_APPROVAL"
  | "WAITING_FINALITY"
  | "RECONCILING"
  | "COMPLETED"
  | "FAILED"
  | "ON_HOLD";
export const OPERATION_LABELS: Record<OperationStatus, string> = {
  PENDING: "대기",
  PROCESSING: "처리 중",
  WAITING_APPROVAL: "Owner 승인 대기",
  WAITING_FINALITY: "블록 확정 대기",
  RECONCILING: "대사 중",
  COMPLETED: "완료",
  FAILED: "실패",
  ON_HOLD: "보류",
};

/** CHAIN_ATTEMPT (03_STATUS_CODE) */
export type AttemptStatus =
  | "CREATED"
  | "SIGNED"
  | "SUBMITTED"
  | "MINED"
  | "FINALIZED"
  | "REVERTED"
  | "UNKNOWN"
  | "REPLACED"
  | "REJECTED";
export const ATTEMPT_LABELS: Record<AttemptStatus, string> = {
  CREATED: "생성",
  SIGNED: "서명",
  SUBMITTED: "제출",
  MINED: "블록 포함",
  FINALIZED: "확정",
  REVERTED: "실패(revert)",
  UNKNOWN: "결과 불명",
  REPLACED: "교체됨",
  REJECTED: "제출 전 거절",
};

/** 03의 업무 구분(businessType) */
export type OperationType =
  "REGISTRATION" | "IDENTITY" | "ISSUANCE" | "REDEMPTION" | "EXECUTION";
export const OPERATION_TYPE_LABELS: Record<OperationType, string> = {
  REGISTRATION: "컨트랙트 등록",
  IDENTITY: "신원 등록",
  ISSUANCE: "최초 발행",
  REDEMPTION: "소각",
  EXECUTION: "체결 이전",
};

export interface ChainAttempt {
  attemptId: string;
  nonce: number;
  signerAddress: string;
  status: AttemptStatus;
  txHash: string;
  submittedAt?: string;
  /** 영수증 상태. 아직 없으면 null, 실패 0, 성공 1 */
  receiptStatus: 0 | 1 | null;
  blockNumber?: number;
  blockHash?: string;
  note?: string;
}

export interface ChainOperation {
  operationId: string;
  type: OperationType;
  productNo: string;
  /** 03의 단계(phase) 값 */
  phase: string;
  status: OperationStatus;
  attempts: ChainAttempt[];
  /** 비동기 실패 코드(04). 없으면 정상 */
  failureCode?: string;
  startedAt: string;
}

export interface SecurityRecord {
  productNo: string;
  securityCode: string;
  name: string;
  createdAt: string;
  createdBy: string;
}

export interface ChainRegistration {
  productNo: string;
  status: RegistrationStatus;
  factorySalt: string;
  tokenAddress: string;
  contractAddresses: string[];
  creationTxHash: string;
  setupTxHashes: string[];
  verifiedBlockHash?: string;
  failureCode?: string;
  registeredAt: string;
  registeredBy: string;
  operationId: string;
}

export interface Verification {
  recordId: string;
  status: VerificationStatus;
  verificationType: string;
  expiresAt?: string;
  at: string;
  by: string;
}

export interface WalletBinding {
  walletAddress: string;
  status: "ACTIVE" | "REVOKED";
  at: string;
  by: string;
}

export interface IdentityRecord {
  status: IdentityStatus;
  operationId: string;
  at: string;
  by: string;
}

export interface SecurityView {
  record?: SecurityRecord;
  lifecycleStatus: ApiLifecycleStatus;
  tradingStatus: ApiTradingStatus;
  version: number;
}
