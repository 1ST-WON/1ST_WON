import { createStatusMapper } from "@/shared/api/status";
import type { IssueStatus } from "./types";

/** INITIAL_ISSUANCE (03_STATUS_CODE) */
export type ApiIssuanceStatus =
  | "PENDING"
  | "WAITING_APPROVAL"
  | "PROCESSING"
  | "RECONCILING"
  | "COMPLETED"
  | "FAILED"
  | "ON_HOLD";

/**
 * - PENDING(발행 작업 생성, 명세 대기)은 웹의 "발행 준비"다.
 * - PROCESSING(온체인 실행)과 RECONCILING(체인 확정 후 대사 중)은 직원 화면에서 구분하지 않고 "발행 진행 중"으로 묶는다.
 * - COMPLETED(대사까지 끝남)는 웹의 "발행 완료"다.
 * - 웹의 CONFIRMED(발행 확정)는 명세에 대응하는 상태·API가 없는 웹 전용 단계다. 백엔드는 이 값을 주지 않는다.
 *   (팀 확인 필요: 발행 확정을 직원이 따로 누르는 단계로 둘지, COMPLETED 자체를 확정으로 볼지)
 * - FAILED·ON_HOLD는 웹에도 같은 이름의 상태를 두었다.
 */
export const issuanceStatus = createStatusMapper<
  ApiIssuanceStatus,
  IssueStatus
>("발행", {
  PENDING: "READY",
  WAITING_APPROVAL: "WAITING_APPROVAL",
  PROCESSING: "ISSUING",
  RECONCILING: "ISSUING",
  COMPLETED: "ISSUED",
  FAILED: "FAILED",
  ON_HOLD: "ON_HOLD",
});
