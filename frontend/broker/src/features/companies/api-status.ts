import { createStatusMapper } from "@/shared/api/status";
import type { CompanyStatus } from "./types";

/** COMPANY (03_STATUS_CODE): PENDING, APPROVED, REJECTED */
export type ApiCompanyStatus = "PENDING" | "APPROVED" | "REJECTED";

/**
 * 웹의 REVIEWING(검토 중), SUPPLEMENT(보완 요청)는 기업 상태 명세에 없는 웹 전용 값이다.
 * 백엔드는 이 값을 주지 않으므로 연동 후에는 PENDING(등록 대기)으로만 보인다.
 * 두 값이 정말 필요한지는 팀에서 정해야 한다(필요하면 명세에 추가 요청).
 */
export const companyStatus = createStatusMapper<
  ApiCompanyStatus,
  CompanyStatus
>("기업", {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
});
