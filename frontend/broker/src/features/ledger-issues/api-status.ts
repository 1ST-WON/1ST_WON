import { createStatusMapper } from "@/shared/api/status";
import type { IssueStatus } from "./store";

/** RECONCILIATION_CASE (03_STATUS_CODE) */
export type ApiReconciliationCaseStatus =
  "OPEN" | "INVESTIGATING" | "RETRY_PENDING" | "RESOLVED" | "ON_HOLD";

/**
 * 웹의 처리 단계는 3개(미처리 → 확인 완료 → 해결)다.
 * - INVESTIGATING(원인 조사 중)과 RETRY_PENDING(재처리 대기)은 직원이 원 처리 결과를 확인한 "확인 완료"로 본다.
 *   웹은 확인 완료 상태에서만 재처리·예외 보정을 허용한다.
 * - ON_HOLD(보류)는 아직 직원 조치가 끝나지 않았으므로 "미처리"로 둔다. 보류 전용 표시가 필요하면 팀과 정한다.
 */
export const reconciliationCaseStatus = createStatusMapper<
  ApiReconciliationCaseStatus,
  IssueStatus
>("원장 사례", {
  OPEN: "OPEN",
  INVESTIGATING: "CHECKED",
  RETRY_PENDING: "CHECKED",
  RESOLVED: "RESOLVED",
  ON_HOLD: "OPEN",
});
