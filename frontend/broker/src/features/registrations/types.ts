import type { HistoryEntry } from "@/features/applications/types";
import type { ContractType } from "@/features/contracts/types";

export const REG_STATUSES = [
  "REQUESTED",
  "PROCESSING",
  "APPROVED",
  "FAILED",
] as const;
export type RegStatus = (typeof REG_STATUSES)[number];

export const REG_STATUS_LABELS: Record<RegStatus, string> = {
  REQUESTED: "요청",
  PROCESSING: "처리 중",
  APPROVED: "승인",
  FAILED: "실패",
};

export function isRegStatus(value: unknown): value is RegStatus {
  return (
    typeof value === "string" &&
    (REG_STATUSES as readonly string[]).includes(value)
  );
}

export interface Registration {
  applicationId: string;
  productNo: string;
  /** 요청 시점의 최종 발행 수량(배정 확정 결과). 전자등록·토큰 발행의 기준 수량이다. */
  units: string;
  status: RegStatus;
  requestedAt: string;
  requestedBy: string;
  decidedAt?: string;
  registrationNo?: string;
  rejectReason?: string;
  history: HistoryEntry[];
}

export interface RegQuery {
  productNo?: string;
  title?: string;
  company?: string;
  type?: ContractType;
  status?: RegStatus;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export const REASON_MAX = 500;

export type { ActionResult } from "@/features/applications/types";
