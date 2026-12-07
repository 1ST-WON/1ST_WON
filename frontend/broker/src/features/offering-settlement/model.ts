import type { PublicationDetail } from "@/features/offering-documents/api";
import { formatTime } from "@/features/offering-documents/components";
import { amountForUnits, formatUnits, formatWon } from "@/shared/lib/money";
import type { Settlement } from "./api";

export const stages = {
  subscription: {
    title: "청약 현황 및 마감 관리",
    path: "/subscriptions",
    list: "청약 공모 목록",
  },
  allocation: {
    title: "배정 관리",
    path: "/allocations",
    list: "배정 대상 목록",
  },
  payment: {
    title: "납입·환불 관리",
    path: "/payment-refunds",
    list: "납입·환불 목록",
  },
  registration: {
    title: "전자등록 관리",
    path: "/registrations",
    list: "전자등록 목록",
  },
  issuance: {
    title: "토큰 발행 관리",
    path: "/token-issuance",
    list: "토큰 발행 목록",
  },
  payout: {
    title: "조달금 지급 관리",
    path: "/payouts",
    list: "조달금 지급 목록",
  },
} as const;

export type Stage = keyof typeof stages;

export const statusLabels: Record<string, string> = {
  SCHEDULED: "청약 예정",
  OPEN: "청약 중",
  CLOSED: "청약 마감",
  CANCELLED: "취소",
  CONFIRMED: "확정",
  FAILED: "실패",
  REQUESTED: "요청",
  APPROVED: "승인",
  REJECTED: "반려",
  PENDING: "대기",
  WAITING_APPROVAL: "Owner 승인 대기",
  PROCESSING: "처리 중",
  RECONCILING: "대사 중",
  COMPLETED: "완료",
  ON_HOLD: "보류",
  APPLIED: "반영 완료",
  APPLYING: "반영 중",
  MISMATCH: "불일치",
  RECEIVED: "접수",
  VALID: "유효",
  INVALID: "무효",
  ALLOCATED: "배정",
  NOT_ALLOCATED: "미배정",
  PAID: "지급 완료",
};

export const stageStatuses: Record<Stage, string[]> = {
  subscription: ["SCHEDULED", "OPEN", "CLOSED", "CANCELLED"],
  allocation: [],
  payment: [],
  registration: ["REQUESTED", "APPROVED", "REJECTED"],
  issuance: [
    "PENDING",
    "WAITING_APPROVAL",
    "PROCESSING",
    "RECONCILING",
    "COMPLETED",
    "FAILED",
    "ON_HOLD",
  ],
  payout: [],
};

export function stageStatus(stage: Stage, settlement?: Settlement) {
  switch (stage) {
    case "subscription":
      return settlement?.subscriptionStatus;
    case "allocation":
      return settlement?.allocation?.status;
    case "payment":
      return settlement?.payment?.status;
    case "registration":
      return settlement?.registration?.status;
    case "issuance":
      return settlement?.issuance?.status;
    case "payout":
      return settlement?.payout?.status;
  }
}

export function label(status?: string | null) {
  return status ? (statusLabels[status] ?? status) : "";
}

export function won(amount?: string | null) {
  return amount == null ? "" : formatWon(amount);
}

export function units(amount?: string | null) {
  return amount == null ? "" : formatUnits(amount);
}

export function time(at?: string | null) {
  return formatTime(at) ?? "";
}

export function subscriptionAmount(data: PublicationDetail, quantity?: string) {
  return quantity != null && data.unitPrice != null
    ? won(amountForUnits(quantity, data.unitPrice))
    : "";
}

export function securityType(data: PublicationDetail) {
  return data.productType === "INVESTMENT_CONTRACT"
    ? "투자계약증권"
    : (data.productType ?? "");
}
