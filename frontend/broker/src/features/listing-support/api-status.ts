import { createStatusMapper, UnknownStatusError } from "@/shared/api/status";
import type { ListingStatus } from "./types";

/** SECURITY.trading_status (03_STATUS_CODE) */
export type ApiTradingStatus = "NOT_OPEN" | "OPEN" | "SUSPENDED" | "CLOSED";

/** SECURITY.lifecycle_status (03_STATUS_CODE) */
export type ApiLifecycleStatus =
  | "PREPARING"
  | "READY_FOR_ISSUANCE"
  | "ISSUING"
  | "ISSUED"
  | "CLOSING"
  | "REDEEMING"
  | "EXTINGUISHED"
  | "CANCELLED";

export const tradingStatus = createStatusMapper<
  ApiTradingStatus,
  ListingStatus
>("거래", {
  NOT_OPEN: "NOT_TRADABLE",
  OPEN: "TRADABLE",
  SUSPENDED: "RESTRICTED",
  CLOSED: "CLOSED",
});

/** 생애주기 값이 명세에 있는지만 확인하는 변환기. 값 자체는 그대로 쓴다. */
export const lifecycleStatus = createStatusMapper<
  ApiLifecycleStatus,
  ApiLifecycleStatus
>("종목 생애주기", {
  PREPARING: "PREPARING",
  READY_FOR_ISSUANCE: "READY_FOR_ISSUANCE",
  ISSUING: "ISSUING",
  ISSUED: "ISSUED",
  CLOSING: "CLOSING",
  REDEEMING: "REDEEMING",
  EXTINGUISHED: "EXTINGUISHED",
  CANCELLED: "CANCELLED",
});

/**
 * 종목의 거래 상태와 생애주기를 웹의 거래 상태로 합친다.
 *
 * 명세는 사업 종료를 시작하는 순간 trading_status를 CLOSED로 바꾸고 되돌리지 않는다.
 * 웹은 종료 진행 중(CLOSING·REDEEMING)을 "거래 제한(사유: 사업 종료 대기)"으로 보여 주고,
 * 소각까지 끝나 EXTINGUISHED가 되어야 "거래 종료"로 보여 준다. 그래서 두 값을 같이 봐야 한다.
 * 모르는 값은 UnknownStatusError로 드러낸다.
 */
export function listingStateOf(
  trading: string,
  lifecycle: string,
): { status: ListingStatus; closing: boolean } {
  const phase = lifecycleStatus.fromApi(lifecycle);
  const status = tradingStatus.fromApi(trading);
  const closing =
    status === "CLOSED" && (phase === "CLOSING" || phase === "REDEEMING");
  return { status: closing ? "RESTRICTED" : status, closing };
}

export { UnknownStatusError };
