import type { HistoryEntry } from "@/features/applications/types";

// ── 사업 실적 (REQ-SEC-027) ─────────────────────────────────

export const REPORT_STATUSES = [
  "SUBMITTED",
  "REVIEWING",
  "CONFIRMED",
  "REJECTED",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  SUBMITTED: "제출",
  REVIEWING: "검토 중",
  CONFIRMED: "확정",
  REJECTED: "반려",
};

/** 기업 웹이 제출한 사업 실적. 반려 후 다시 내면 새 버전이 된다. */
export interface PerformanceReport {
  id: string;
  applicationId: string;
  listingCode: string;
  /** 결산 구분. 사업당 하나뿐이며 재제출본은 version이 올라간다. */
  period: string;
  version: number;
  status: ReportStatus;
  revenueWon: string;
  costWon: string;
  /** 사업 진행 현황 */
  summary: string;
  evidenceName: string;
  submittedAt: string;
  rejectReason?: string;
  confirmedAt?: string;
  confirmedBy?: string;
  history: HistoryEntry[];
}

// ── 이익 분배 ───────────────────────────────────────────────

export const TIMEZONE = "Asia/Seoul";

/** 사업당 이익 분배는 1회뿐이다(API v9: round_no=1). 실적은 이 분배의 제출 버전으로 관리한다. */
export const SINGLE_PERIOD = "사업 결산";

export interface RoundItem {
  accountNo: string;
  investorName: string;
  /** 기준 시각의 확정 보유 좌수 */
  units: string;
  /** 확정 분배금 */
  amountWon: string;
}

export interface DistributionRound {
  id: string;
  applicationId: string;
  listingCode: string;
  period: string;
  reportId: string;
  baseDate: string;
  baseAt: string;
  timezone: string;
  /** 확정 사업손익 */
  netProfitWon: string;
  /** 분배 재원 = max(손익, 0) */
  fundsWon: string;
  investorShareBp: string;
  totalUnits: string;
  /** 기준일 권리자 스냅샷과 계좌별 분배금(이후 거래가 확정되어도 바뀌지 않는다) */
  items: RoundItem[];
  investorTotalWon: string;
  /** 기업 몫 = 재원 − 투자자 분배 합계(원 단위 내림 잔액 포함) */
  companyWon: string;
  confirmedAt: string;
  confirmedBy: string;
}

// ── 지급 (REQ-SEC-028) ──────────────────────────────────────

export type PayItemStatus = "PENDING" | "PAID" | "FAILED";

export const PAY_ITEM_LABELS: Record<PayItemStatus, string> = {
  PENDING: "대기",
  PAID: "완료",
  FAILED: "실패",
};

export interface PayItem {
  accountNo: string;
  investorName: string;
  amountWon: string;
  status: PayItemStatus;
  attempts: number;
  paidAt?: string;
  failReason?: string;
  /** 이체 참조 번호 */
  ref?: string;
}

export interface PayoutRequest {
  roundId: string;
  requestedAt: string;
  requestedBy: string;
  /** 발행인이 확인해 준 지급 재원 */
  fundedWon: string;
  /** 지급 대상: 분배금이 0원인 계좌는 포함하지 않는다. */
  items: PayItem[];
  /** 처리가 끝난 시각. 지급 대상이 없으면 현금 지급 없이 완료된다. */
  completedAt?: string;
  history: HistoryEntry[];
}

/**
 * 이익 분배 상태(API 명세 v9). DRAFT(분배 확정 전)는 화면에 분배가 아직 없어서 따로 두지 않는다.
 * 분배 확정(CONFIRMED) → 지급 진행(PAYMENT_PENDING) → 지급 완료(PAID).
 */
export const ROUND_STATUSES = ["CONFIRMED", "PAYMENT_PENDING", "PAID"] as const;
export type RoundStatus = (typeof ROUND_STATUSES)[number];

export const ROUND_STATUS_LABELS: Record<RoundStatus, string> = {
  CONFIRMED: "분배 확정",
  PAYMENT_PENDING: "지급 진행",
  PAID: "지급 완료",
};

/** 지급 진행 상세(분배 상태가 지급 진행일 때 실제 처리 현황). 지급 요청 전이면 NONE. */
export const PAYOUT_STATUSES = [
  "NONE",
  "WAITING",
  "PARTIAL",
  "DONE",
  "FAILED",
] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  NONE: "요청 전",
  WAITING: "대기",
  PARTIAL: "부분 완료",
  DONE: "완료",
  FAILED: "실패",
};

export interface DistQuery {
  title?: string;
  company?: string;
  /** 탭 키 */
  tab?: string;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export const REASON_MAX = 500;

export type { ActionResult } from "@/features/applications/types";
