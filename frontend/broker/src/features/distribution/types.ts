import type { HistoryEntry } from "@/features/applications/types";

// ── 사업 실적 (REQ-SEC-027) ─────────────────────────────────

export const REPORT_STATUSES = [
  "SUBMITTED",
  "REVIEWING",
  "APPROVED",
  "REJECTED",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  SUBMITTED: "심사 대기",
  REVIEWING: "검토 중",
  APPROVED: "승인",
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
  decidedAt?: string;
  decidedBy?: string;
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

/** 분배 회차 상태. 산정 → 지급 금액 확정 → 지급 완료 순서로 진행하고, 보류는 처리가 멈춘 회차다. */
export const ROUND_STATUSES = [
  "CALCULATED",
  "CONFIRMED",
  "COMPLETED",
  "ON_HOLD",
] as const;
export type RoundStatus = (typeof ROUND_STATUSES)[number];

/** 목록·상세에 보이는 지급 상태. 확정 이후는 지급 요청 ID와 지급 예정액으로 나뉜다. */
export type RoundDisplay =
  | "CALCULATED"
  | "AWAITING_REQUEST"
  | "REQUEST_RECEIVED"
  | "COMPLETED"
  | "NO_PAYOUT"
  | "ON_HOLD";

export const ROUND_DISPLAY_LABELS: Record<RoundDisplay, string> = {
  CALCULATED: "산정 완료",
  AWAITING_REQUEST: "지급 요청 대기",
  REQUEST_RECEIVED: "지급 요청 접수",
  COMPLETED: "지급 완료",
  NO_PAYOUT: "지급 대상 없음",
  ON_HOLD: "보류",
};

export interface DistributionRound {
  id: string;
  applicationId: string;
  listingCode: string;
  period: string;
  reportId: string;
  baseDate: string;
  baseAt: string;
  timezone: string;
  status: RoundStatus;
  /** 직원이 지급 금액을 확정하거나 지급 요청이 들어올 때마다 오른다. 오래된 화면의 요청을 걸러낸다. */
  version: number;
  /** 확정 사업손익 */
  netProfitWon: string;
  /** 직원이 입력한 분배 재원 */
  fundsWon: string;
  investorShareBp: string;
  totalUnits: string;
  /** 기준일 권리자 스냅샷과 계좌별 분배금(이후 거래가 확정되어도 바뀌지 않는다) */
  items: RoundItem[];
  investorTotalWon: string;
  /** 기업 몫 = 재원 − 투자자 분배 합계(원 단위 내림 잔액 포함) */
  companyWon: string;
  calculatedAt: string;
  calculatedBy: string;
  /** 직원이 지급 금액을 확정한 시각. 확정 전에는 없다. */
  confirmedAt?: string;
  confirmedBy?: string;
  holdReason?: string;
  history: HistoryEntry[];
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
  paidAt?: string;
  /** 이체 참조 번호 */
  ref?: string;
}

export interface PayoutRequest {
  roundId: string;
  payoutRequestId: string;
  requestedAt: string;
  requestedBy: string;
  /** 발행인이 확인해 준 지급 재원 */
  fundedWon: string;
  /** 지급 대상: 분배금이 0원인 계좌는 포함하지 않는다. */
  items: PayItem[];
  completedAt?: string;
}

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
