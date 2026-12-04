import type { HistoryEntry } from "@/features/applications/types";
import type { OwnerApproval } from "@/features/owner-approval/types";

export const ISSUE_STATUSES = [
  "READY",
  "WAITING_APPROVAL",
  "ISSUING",
  "ISSUED",
  "CONFIRMED",
  "FAILED",
  "ON_HOLD",
] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  READY: "발행 준비",
  WAITING_APPROVAL: "Owner 승인 대기",
  ISSUING: "발행 진행 중",
  ISSUED: "발행 완료",
  CONFIRMED: "발행 확정",
  FAILED: "발행 실패",
  ON_HOLD: "발행 보류",
};

export function isIssueStatus(value: unknown): value is IssueStatus {
  return (
    typeof value === "string" &&
    (ISSUE_STATUSES as readonly string[]).includes(value)
  );
}

export const NETWORK = "Ethereum Sepolia";
export const TOKEN_STANDARD = "ERC-3643";
export const MINT_METHOD = "batchMint";

/** 지금 눌러야 할 다음 단계 */
export type NextStep = "manifest" | "approval" | "finalize" | "confirm";

export interface TokenIssuance {
  applicationId: string;
  productNo: string;
  status: IssueStatus;
  assignee: string;
  /** 발행 근거가 되는 전자등록번호 */
  registrationNo: string;
  /** 발행 좌수 */
  units: string;
  /** 고객계좌부에 최초 기재할 권리자 수 */
  holders: number;
  readyAt: string;
  /** 확정한 발행 명세의 해시(Owner가 승인하는 대상) */
  manifestHash?: string;
  ownerApproval?: OwnerApproval;
  operationId?: string;
  txHash?: string;
  blockNumber?: number;
  requestedAt?: string;
  finalizedAt?: string;
  confirmedAt?: string;
  /** 비동기 처리에 실패한 경우의 사유 코드(failureCode). 발행 수량은 반영되지 않는다. */
  failure?: { code: string; at: string };
  log: HistoryEntry[];
}

export interface LedgerEntry {
  accountNo: string;
  investorName: string;
  units: string;
}

export interface IssueQuery {
  title?: string;
  company?: string;
  status?: IssueStatus;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export type { ActionResult } from "@/features/applications/types";
