import type { HistoryEntry } from "@/features/applications/types";

export const REQUEST_STATUSES = [
  "WAITING",
  "RECEIVED",
  "CONTRACT",
  "REJECTED",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  WAITING: "접수 대기",
  RECEIVED: "접수 완료",
  CONTRACT: "계약 단계 이동",
  REJECTED: "반려",
};

export function isRequestStatus(value: unknown): value is RequestStatus {
  return (
    typeof value === "string" &&
    (REQUEST_STATUSES as readonly string[]).includes(value)
  );
}

/** 접수 대기·접수 완료 상태에서만 처리할 수 있다. */
export const OPEN_REQUEST_STATUSES: RequestStatus[] = ["WAITING", "RECEIVED"];

export const REQUIRED_DOCUMENTS = [
  { id: "issue-form", name: "발행 신청서", size: "0.8MB" },
  { id: "account-support", name: "계좌관리기관 지원 신청서", size: "0.6MB" },
  { id: "review-result", name: "사업 심사 결과 확인서", size: "0.4MB" },
] as const;

export interface RequestDocument {
  id: string;
  name: string;
  fileName: string;
  size: string;
  submittedAt: string;
}

export interface IssuanceRequest {
  id: string;
  /** 연결된 사업 심사 신청(승인된 사업) */
  applicationId: string;
  status: RequestStatus;
  submittedAt: string;
  assignee?: string;
  desiredAmountWon: string;
  unitPriceWon: string;
  minSuccessRatePercent: string;
  offerFrom: string;
  offerTo: string;
  reason: string;
  documents: RequestDocument[];
  memo: string;
  history: HistoryEntry[];
}

export interface RequestCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface RequestQuery {
  title?: string;
  company?: string;
  requestNo?: string;
  status?: RequestStatus;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export const MEMO_MAX = 500;

export type { ActionResult } from "@/features/applications/types";
