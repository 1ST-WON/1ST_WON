import { createStatusMapper } from "@/shared/api/status";
import type {
  AttemptStatus,
  IdentityStatus,
  OperationStatus,
  RegistrationStatus,
  VerificationStatus,
} from "./types";

// 토큰·체인 화면의 상태값은 03_STATUS_CODE의 값을 그대로 쓴다(웹 이름이 같다).
// 그래도 응답 값은 이 변환기를 거쳐 읽는다. 명세에 없는 값이 오면 조용히 넘기지 않고 바로 드러나게 하기 위해서다.

/** CONTRACT_REGISTRATION */
export const contractRegistrationStatus = createStatusMapper<
  RegistrationStatus,
  RegistrationStatus
>("컨트랙트 등록", {
  PENDING: "PENDING",
  VERIFIED: "VERIFIED",
  FAILED: "FAILED",
  REVOKED: "REVOKED",
});

/** INVESTOR_VERIFICATION */
export const investorVerificationStatus = createStatusMapper<
  VerificationStatus,
  VerificationStatus
>("투자자 검증", {
  PENDING: "PENDING",
  VERIFIED: "VERIFIED",
  REJECTED: "REJECTED",
  EXPIRED: "EXPIRED",
  REVOKED: "REVOKED",
});

/** IDENTITY_REGISTRATION */
export const identityRegistrationStatus = createStatusMapper<
  IdentityStatus,
  IdentityStatus
>("신원 등록", {
  PENDING: "PENDING",
  REGISTERED: "REGISTERED",
  VERIFIED: "VERIFIED",
  FAILED: "FAILED",
  REVOKED: "REVOKED",
});

/** CHAIN_OPERATION (SEC-BC-010) */
export const chainOperationStatus = createStatusMapper<
  OperationStatus,
  OperationStatus
>("체인 작업", {
  PENDING: "PENDING",
  PROCESSING: "PROCESSING",
  WAITING_APPROVAL: "WAITING_APPROVAL",
  WAITING_FINALITY: "WAITING_FINALITY",
  RECONCILING: "RECONCILING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
  ON_HOLD: "ON_HOLD",
});

/** CHAIN_ATTEMPT (SEC-BC-011) */
export const chainAttemptStatus = createStatusMapper<
  AttemptStatus,
  AttemptStatus
>("체인 시도", {
  CREATED: "CREATED",
  SIGNED: "SIGNED",
  SUBMITTED: "SUBMITTED",
  MINED: "MINED",
  FINALIZED: "FINALIZED",
  REVERTED: "REVERTED",
  UNKNOWN: "UNKNOWN",
  REPLACED: "REPLACED",
  REJECTED: "REJECTED",
});
