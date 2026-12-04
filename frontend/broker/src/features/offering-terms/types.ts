import type { HistoryEntry } from "@/features/applications/types";

export const TERM_STATUSES = ["REVIEWING", "PENDING", "CONFIRMED"] as const;
export type TermStatus = (typeof TERM_STATUSES)[number];

export const TERM_STATUS_LABELS: Record<TermStatus, string> = {
  REVIEWING: "조건 검토 중",
  PENDING: "승인 대기",
  CONFIRMED: "확정 완료",
};

export function isTermStatus(value: unknown): value is TermStatus {
  return (
    typeof value === "string" &&
    (TERM_STATUSES as readonly string[]).includes(value)
  );
}

/** 이 화면의 모든 상품은 투자계약증권이다. */
export const SECURITY_TYPE = "투자계약증권" as const;

/**
 * 담당자가 입력하는 조건. 1좌 금액과 모집 좌수만 입력하고, 목표 모집금액은 두 값의 곱으로 계산한다.
 * 최소 성립 비율·청약한도·증거금률·수수료·이익배분율은 시연 정책 고정값이라 입력하지 않는다.
 * 금액·좌수는 정수 문자열이다.
 */
export interface TermsDraft {
  unitPriceWon: string;
  units: string;
  offerFrom: string;
  offerTo: string;
  allocationDate: string;
  paymentDate: string;
  memo: string;
}

/** 조건 작성 당시에 적용한 정책 값. 정책과 다르면 검토 항목이 통과하지 않는다. */
export interface PolicySnapshot {
  minSuccessRatePercent: number;
  individualLimitPercent: number;
  marginRatePercent: number;
  issuanceFeePercent: string;
  brokerageFeePercent: string;
  investorSharePercent: number;
  companySharePercent: number;
}

export interface TermCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

/**
 * 연결 식별정보. Mock 식별자라서 실제 API 명세가 확정되면 필드명과 형식을 그에 맞게 바꾼다.
 */
export interface ConditionRefs {
  /** 기업 식별(Mock: 사업자등록번호) */
  companyKey: string;
  /** 사업 ID(사업 심사 신청 번호) */
  businessId: string;
  issuanceRequestId: string;
  contractId: string;
  contractVersion: number;
  productNo: string;
  /** 공모 회차 ID(Mock) */
  offeringRoundId: string;
  termsVersion: number;
}

/** 조건 확정 당시에 고정한 내용. 이후 증권신고 관리가 이 확정 조건을 참조한다. */
export interface Confirmation {
  confirmedAt: string;
  confirmedBy: string;
  refs: ConditionRefs;
  /** 확정 시점의 입력값과 검토 결과 */
  draft: TermsDraft;
  checks: TermCheck[];
}

export interface Condition {
  applicationId: string;
  productNo: string;
  status: TermStatus;
  assignee: string;
  registeredAt: string;
  /** 저장할 때마다 1씩 오르는 공모 조건 버전 */
  termsVersion: number;
  draft: TermsDraft;
  policy: PolicySnapshot;
  confirmation?: Confirmation;
  history: HistoryEntry[];
}

export interface TermsQuery {
  title?: string;
  company?: string;
  status?: TermStatus;
  type?: typeof SECURITY_TYPE;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export const MEMO_MAX = 500;

export type { ActionResult } from "@/features/applications/types";
