import { createStatusMapper } from "@/shared/api/status";
import type { AllocStatus } from "./types";

/** ALLOCATION_RUN (03_STATUS_CODE) */
export type ApiAllocationRunStatus =
  "PENDING" | "PROCESSING" | "CONFIRMED" | "FAILED";

/** 웹 배정 상태 + 명세에만 있는 실패 */
export type AllocWebStatus = AllocStatus | "FAILED";

/**
 * 명세의 배정 실행(SEC-015)은 판정과 확정을 한 번에 한다. 그래서 웹의 COMPUTED(계산 완료, 확정 전)는
 * 웹 전용 중간 단계이고 백엔드는 주지 않는다. PENDING·PROCESSING은 아직 확정 전이라 "배정 준비"로 본다.
 * FAILED는 웹에 보여 줄 상태가 없어 연동 전에 화면에 추가해야 한다.
 */
export const allocationRunStatus = createStatusMapper<
  ApiAllocationRunStatus,
  AllocWebStatus
>("배정 실행", {
  PENDING: "READY",
  PROCESSING: "READY",
  CONFIRMED: "DONE",
  FAILED: "FAILED",
});
