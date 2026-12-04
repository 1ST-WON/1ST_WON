import type { HistoryEntry } from "@/features/applications/types";

/**
 * 거래 상태(API v9). 별도 거래지원 승인은 없다.
 * 발행 확정과 대사가 끝나면 자동으로 거래 가능이 되고, 직원은 거래를 제한·해제한다.
 * 사업 종료가 확정되면 거래 종료가 된다.
 */
export const LISTING_STATUSES = [
  "NOT_TRADABLE",
  "TRADABLE",
  "RESTRICTED",
  "CLOSED",
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const LISTING_STATUS_LABELS: Record<ListingStatus, string> = {
  NOT_TRADABLE: "거래 불가",
  TRADABLE: "거래 중",
  RESTRICTED: "거래 제한",
  CLOSED: "거래 종료",
};

/**
 * 주소별 동결·해제(API SEC-045)의 쓰기 스위치. 명세상 실제 컨트랙트 ABI를 확인하기 전에는 쓰기를 비활성으로 둔다.
 * ABI 확인 뒤 true로 바꾸고 store의 restrictTransfer를 백엔드 호출로 연결한다.
 */
export const TRANSFER_RESTRICTION_WRITE_ENABLED = false;

/** 사업 종료 대기로 거래를 제한할 때 쓰는 사유. 이 사유의 제한은 신규 주문만 막고 기존 체결의 결제·이전은 계속 처리한다. */
export const CLOSURE_REASON = "사업 종료 대기";

/** 종료 대사가 끝나 종료를 확정할 때 쓰는 사유 */
export const CLOSURE_CONFIRM_REASON = "사업 종료 확정";

/** 발행 확정으로 거래 가능해질 때 이력에 남기는 처리명. 주문·분배 시연 데이터가 이 시각을 기준으로 한다. */
export const TRADABLE_ACTION = "거래 가능 전환";

export function isListingStatus(value: unknown): value is ListingStatus {
  return (
    typeof value === "string" &&
    (LISTING_STATUSES as readonly string[]).includes(value)
  );
}

export const EXCHANGES = ["장외거래소", "대체거래소"] as const;
export type Exchange = (typeof EXCHANGES)[number];

export function isExchange(value: unknown): value is Exchange {
  return (
    typeof value === "string" &&
    (EXCHANGES as readonly string[]).includes(value)
  );
}

export interface Listing {
  applicationId: string;
  productNo: string;
  /** 종목코드(Mock 형식). 실제 코드 체계가 정해지면 교체한다. */
  code: string;
  name: string;
  status: ListingStatus;
  exchange: Exchange;
  /** 발행·대사가 끝나 종목으로 등록된 시각 */
  registeredAt: string;
  /** 발행 확정으로 거래 가능해진 시각 */
  tradableAt?: string;
  restrictReason?: string;
  closedAt?: string;
  history: HistoryEntry[];
}

export interface ListingQuery {
  code?: string;
  name?: string;
  company?: string;
  status?: ListingStatus;
  exchange?: Exchange;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export const REASON_MAX = 300;

export type { ActionResult } from "@/features/applications/types";
