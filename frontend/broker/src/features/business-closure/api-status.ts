import { createStatusMapper } from "@/shared/api/status";
import type { ClosureStatus } from "./store";

/** CLOSEOUT (03_STATUS_CODE) */
export type ApiCloseoutStatus =
  | "PREPARING"
  | "BLOCKED"
  | "PAUSING"
  | "WAITING_APPROVAL"
  | "REDEEMING"
  | "RECONCILING"
  | "COMPLETED"
  | "FAILED";

/**
 * - PREPARING(준비)·BLOCKED(미결 존재)·PAUSING(온체인 이전 정지 중)은 직원이 할 일이 없는 "종료 대기"로 묶는다.
 *   막힌 사유는 상세의 blockers로 보여 준다.
 * - REDEEMING(소각 중)과 RECONCILING(대사 중)은 "처리 중"이다.
 * - FAILED는 웹의 "불일치"로 보여 준다. 웹에는 실패 전용 상태가 없어 가장 가까운 상태에 맞췄다. 팀 확인 필요.
 * - 웹의 ACTIVE(운영 중)는 종료 작업이 아직 없는 종목에 대한 웹 전용 값이다. 백엔드는 주지 않는다.
 */
export const closeoutStatus = createStatusMapper<
  ApiCloseoutStatus,
  ClosureStatus
>("사업 종료", {
  PREPARING: "STANDBY",
  BLOCKED: "STANDBY",
  PAUSING: "STANDBY",
  WAITING_APPROVAL: "WAITING_APPROVAL",
  REDEEMING: "PROCESSING",
  RECONCILING: "PROCESSING",
  COMPLETED: "CLOSED",
  FAILED: "MISMATCH",
});
