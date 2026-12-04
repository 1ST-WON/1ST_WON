export type ActionResult = { ok: true } | { ok: false; message: string };

/** MTS에서 들어온 청약 한 건. 투자자 이름은 마스킹된 값만 둔다. */
export interface Subscription {
  id: string;
  investorId: string;
  investorName: string;
  units: string;
  depositWon: string;
  subscribedAt: string;
  idempotencyKey: string;
}

/** SEC-019 청약 마감 확정 시점의 집계 */
export interface ClosingRecord {
  totalUnits: string;
  totalDepositWon: string;
  investorCount: number;
  subscriptionCount: number;
  closedBy: string;
  closedAt: string;
}

export type AllocationOutcome =
  "OVERSUBSCRIBED" | "FULLY_SUBSCRIBED" | "PARTIAL" | "FAILED";

export const ALLOCATION_OUTCOME_LABELS: Record<AllocationOutcome, string> = {
  OVERSUBSCRIBED: "초과 청약 · 균등 배분",
  FULLY_SUBSCRIBED: "전량 청약 · 신청 수량 배정",
  PARTIAL: "부분 성립 · 모인 만큼 발행",
  FAILED: "미성립 · 모집 취소",
};

export type RefundStatus = "NONE" | "PENDING" | "COMPLETED";

export interface InvestorAllocation {
  investorId: string;
  investorName: string;
  firstSubscribedAt: string;
  requestedUnits: string;
  allocatedUnits: string;
  depositWon: string;
  paymentWon: string;
  refundWon: string;
  refundStatus: RefundStatus;
  refundedAt?: string;
}

export interface AllocationResult {
  outcome: AllocationOutcome;
  requestedUnits: string;
  issuedUnits: string;
  /** 미발행 소멸 좌수 = 모집 좌수 − 발행 좌수 */
  lapsedUnits: string;
  investorShareBp: string;
  companyShareBp: string;
  rows: InvestorAllocation[];
  computedBy: string;
  computedAt: string;
  confirmedBy?: string;
  confirmedAt?: string;
}

/** 투자자가 청약 전에 확인한 투자설명서 */
export interface ProspectusConfirmation {
  version: number;
  at: string;
}

export interface SubscriptionBook {
  applicationId: string;
  /** 투자자별 투자설명서 확인 기록(가장 최근 버전) */
  prospectusConfirmations?: Record<string, ProspectusConfirmation>;
  subscriptions: Subscription[];
  closing?: ClosingRecord;
  allocation?: AllocationResult;
}

export interface SubscribeInput {
  investorId: string;
  investorName: string;
  investorType: "INDIVIDUAL" | "CORPORATE";
  units: string;
  idempotencyKey: string;
}

export type SubscribeResult =
  | { ok: true; replayed: boolean; subscription: Subscription }
  | { ok: false; status: 400 | 404 | 409; code: string; message: string };
