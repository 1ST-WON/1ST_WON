import { createStatusMapper } from "@/shared/api/status";
import type { RegStatus } from "./types";

/** ELECTRONIC_REGISTRATION (03_STATUS_CODE) */
export type ApiRegistrationStatus = "REQUESTED" | "APPROVED" | "REJECTED";

/**
 * 웹의 FAILED(실패)는 명세의 REJECTED(거절)에 해당한다.
 * 웹의 PROCESSING(처리 중)은 명세에 없어 백엔드는 주지 않는다. 요청 후 결과 대기는 REQUESTED로 온다.
 */
export const registrationStatus = createStatusMapper<
  ApiRegistrationStatus,
  RegStatus
>("전자등록", {
  REQUESTED: "REQUESTED",
  APPROVED: "APPROVED",
  REJECTED: "FAILED",
});
