import type { HistoryEntry } from "@/features/applications/types";

/**
 * 체결 한 건의 결제·권리이전 진행 상태.
 * 결제 대기 → 결제 준비 → 권리이전 중 → 온체인 확정 → 결제 완료(원화·계좌부 반영). 어느 단계에서든 실패하면 보류.
 */
export const SETTLEMENT_STATUSES = [
  "PENDING",
  "READY",
  "TRANSFERRING",
  "FINALIZED",
  "SETTLED",
  "ON_HOLD",
] as const;
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];

export const SETTLEMENT_STATUS_LABELS: Record<SettlementStatus, string> = {
  PENDING: "결제 대기",
  READY: "결제 준비",
  TRANSFERRING: "권리이전 중",
  FINALIZED: "온체인 확정",
  SETTLED: "결제 완료",
  ON_HOLD: "보류",
};

export function isSettlementStatus(value: unknown): value is SettlementStatus {
  return (
    typeof value === "string" &&
    (SETTLEMENT_STATUSES as readonly string[]).includes(value)
  );
}

export const CHAIN_ID = 11155111;
export const NETWORK_NAME = "Ethereum Sepolia";
export const TOKEN_STANDARD_NAME = "ERC-3643";

export interface Check {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

/** 권리이전(Sepolia ERC-3643 transfer) 기록. tradeId·operationId·txHash를 연결한다. */
export interface TransferProof {
  operationId: string;
  txHash: string;
  chainId: number;
  tokenAddress: string;
  fromAddress: string;
  toAddress: string;
  units: string;
  requestedAt: string;
  /** 이전 직전 확인 결과 */
  preChecks: Check[];
  blockNumber?: number;
  logIndex?: number;
  finalizedAt?: string;
  /** finalized 증빙 검증 결과 */
  proofChecks?: Check[];
}

export interface Settlement {
  tradeId: string;
  status: SettlementStatus;
  preparedAt?: string;
  preparedBy?: string;
  transfer?: TransferProof;
  settledAt?: string;
  settledBy?: string;
  /** 보류 사유. 해제하면 사라지고 이력에 남는다. */
  hold?: {
    at: string;
    code: string;
    reason: string;
    fromStatus: SettlementStatus;
  };
  history: HistoryEntry[];
}

export interface TradeQuery {
  tradeId?: string;
  code?: string;
  title?: string;
  /** 탭 키(페이지별로 묶는 방식이 다르다) */
  tab?: string;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

/** 계좌 단위 대사 결과 */
export type ReconVerdict = "MATCHED" | "EXPLAINED" | "UNEXPLAINED";

export const RECON_VERDICT_LABELS: Record<ReconVerdict, string> = {
  MATCHED: "일치",
  EXPLAINED: "설명 가능한 차이",
  UNEXPLAINED: "설명 불가",
};

export interface ReconRow {
  accountNo: string;
  investorName: string;
  /** 기준 블록까지의 온체인 잔고 */
  onchainUnits: string;
  /** 확정 계좌부 잔고 */
  ledgerUnits: string;
  /** 온체인 확정·DB 미반영 순증감 */
  pendingNet: string;
  /** 온체인 − (확정 계좌부 + 미반영 순증감). 0이어야 한다. */
  difference: string;
  verdict: ReconVerdict;
  /** 미반영 체결 ID */
  pendingTrades: string[];
}

export interface ReconRun {
  id: string;
  listingCode: string;
  at: string;
  by: string;
  /** 대사 기준 블록 */
  blockNumber: number;
  rows: ReconRow[];
  /** 전체 권리자 합계(온체인) = 발행 좌수 */
  totalOnchain: string;
  issuedUnits: string;
  /** 원화 정산 합계: 매수 차감 = 매도 지급 + 수수료 수익이어야 한다. */
  cashDifference: string;
  verdict: ReconVerdict;
}

export type { ActionResult } from "@/features/applications/types";
