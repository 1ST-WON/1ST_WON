import { UnknownStatusError } from "@/shared/api/status";
import type { SettlementStatus } from "./types";

/** EXECUTION */
export type ApiExecutionStatus =
  "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED" | "ON_HOLD";
/** API.chainStatus */
export type ApiChainStatus =
  "PENDING" | "SUBMITTED" | "MINED" | "FINALIZED" | "REVERTED" | "UNKNOWN";
/** CASH_SETTLEMENT */
export type ApiCashStatus =
  "PENDING" | "RESERVED" | "SETTLED" | "FAILED" | "RELEASED";
/** API.ledgerStatus */
export type ApiLedgerStatus =
  "PENDING" | "APPLYING" | "APPLIED" | "FAILED" | "MISMATCH";

/** SEC-027·MTS-019가 주는 체결 한 건의 상태 묶음 */
export interface ApiExecutionState {
  status: ApiExecutionStatus;
  chainStatus: ApiChainStatus;
  cashStatus: ApiCashStatus;
  ledgerStatus: ApiLedgerStatus;
}

const EXECUTION: readonly string[] = [
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "ON_HOLD",
];
const CHAIN: readonly string[] = [
  "PENDING",
  "SUBMITTED",
  "MINED",
  "FINALIZED",
  "REVERTED",
  "UNKNOWN",
];
const CASH: readonly string[] = [
  "PENDING",
  "RESERVED",
  "SETTLED",
  "FAILED",
  "RELEASED",
];
const LEDGER: readonly string[] = [
  "PENDING",
  "APPLYING",
  "APPLIED",
  "FAILED",
  "MISMATCH",
];

function assertKnown(domain: string, value: string, known: readonly string[]) {
  if (!known.includes(value)) throw new UnknownStatusError(domain, value);
}

/**
 * 체결의 결제 상태를 웹 화면 상태 하나로 바꾼다.
 *
 * 규칙(03_STATUS_CODE): 체인 FINALIZED + 현금 SETTLED + 원장 APPLIED가 모두 맞을 때만 결제 완료다.
 * 백엔드 status가 COMPLETED여도 세 값이 모두 확정이 아니면 완료로 보여 주지 않고 보류로 둔다.
 *
 * 웹에는 FAILED(실행 전 실패, 예약 해제)에 해당하는 상태가 없어 보류로 묶는다. 구분해서 보여야 하면
 * 웹 상태를 추가해야 한다.
 */
export function settlementStatusFromApi(
  state: ApiExecutionState,
): SettlementStatus {
  assertKnown("체결", state.status, EXECUTION);
  assertKnown("체결 체인", state.chainStatus, CHAIN);
  assertKnown("체결 현금", state.cashStatus, CASH);
  assertKnown("체결 장부", state.ledgerStatus, LEDGER);

  const allFinal =
    state.chainStatus === "FINALIZED" &&
    state.cashStatus === "SETTLED" &&
    state.ledgerStatus === "APPLIED";
  if (allFinal) return "SETTLED";

  // 어긋난 완료: 서버는 완료라는데 세 값이 확정이 아니다. 완료로 믿지 않는다.
  if (state.status === "COMPLETED") return "ON_HOLD";

  const stuck =
    state.status === "ON_HOLD" ||
    state.status === "FAILED" ||
    state.chainStatus === "REVERTED" ||
    state.chainStatus === "UNKNOWN" ||
    state.cashStatus === "FAILED" ||
    state.ledgerStatus === "FAILED" ||
    state.ledgerStatus === "MISMATCH";
  if (stuck) return "ON_HOLD";

  if (state.chainStatus === "FINALIZED") return "FINALIZED";
  if (state.chainStatus === "SUBMITTED" || state.chainStatus === "MINED")
    return "TRANSFERRING";
  if (state.cashStatus === "RESERVED") return "READY";
  return "PENDING";
}
