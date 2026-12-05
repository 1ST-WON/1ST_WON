// 체결 정산 저장소(Mock). 거래소 체결(주문 저장소가 받은 매수·매도 한 쌍)마다 결제·권리이전 진행을 관리한다.
// 거래대금·수수료 결제(SEC-023)와 권리이전·계좌부 반영·대사(SEC-024)가 같은 체결 단위 기록을 함께 쓴다.
// 실제 연동 시 권리이전 요청·증빙 조회(requestTransfer, finalizeTransfer)를 Sepolia ERC-3643 컨트랙트 호출과 영수증 조회로 바꾼다.
import type { HistoryEntry } from "@/features/applications/types";
import { listingByCode } from "@/features/listing-support/store";
import { CLOSURE_REASON } from "@/features/listing-support/types";
import {
  allOrders,
  buyReservedOf,
  confirmedUnitsOf,
  sellReservedOf,
} from "@/features/order-management/store";
import type { Order } from "@/features/order-management/types";
import {
  addressOf,
  blockNumberOf,
  shorten,
  tokenAddressOf,
  txHashOf,
} from "@/features/token-issuance/chain";
import { issuanceOf, ledgerOf } from "@/features/token-issuance/store";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import {
  applySettlement,
  burnedOf,
  burnedTotal,
  cashOf,
  isTradeSettled,
} from "./balances";
import { amountsOf, type TradeAmounts } from "./calc";
import { TABS, type TabDef, type Variant } from "./tabs";
import {
  CHAIN_ID,
  SETTLEMENT_STATUSES,
  SETTLEMENT_STATUS_LABELS,
  type Check,
  type ReconRow,
  type ReconRun,
  type ReconVerdict,
  type Settlement,
  type SettlementStatus,
  type TradeQuery,
} from "./types";

export class SettlementRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const SYSTEM = "시스템";
const EXCHANGE = "거래소";
const REVIEWER = "김우리";

interface State {
  map: Map<string, Settlement>;
  recons: ReconRun[];
}

const globalStore = globalThis as typeof globalThis & {
  __settlementStoreV2?: State;
};

// ── 체결 ───────────────────────────────────────────────────

/** 거래소가 보낸 체결 한 건: 매수·매도 주문이 한 쌍으로 연결된 체결 */
export interface Trade {
  id: string;
  listingCode: string;
  applicationId: string;
  listingName: string;
  buyOrder: Order;
  sellOrder: Order;
  units: string;
  priceWon: string;
  executedAt: string;
}

export function listTrades(): Trade[] {
  const orders = allOrders();
  const byId = new Map(orders.map((order) => [order.id, order]));
  const trades: Trade[] = [];
  for (const buy of orders) {
    if (buy.side !== "BUY") continue;
    for (const fill of buy.fills) {
      const sell = fill.counterOrderId
        ? byId.get(fill.counterOrderId)
        : undefined;
      if (!sell || sell.side !== "SELL") continue;
      const listing = listingByCode(buy.listingCode);
      trades.push({
        id: fill.id,
        listingCode: buy.listingCode,
        applicationId: buy.applicationId,
        listingName: listing?.name ?? buy.listingCode,
        buyOrder: buy,
        sellOrder: sell,
        units: fill.units,
        priceWon: fill.priceWon,
        executedAt: fill.at,
      });
    }
  }
  return trades.sort((a, b) =>
    a.executedAt === b.executedAt
      ? b.id.localeCompare(a.id)
      : b.executedAt.localeCompare(a.executedAt),
  );
}

function state(): State {
  if (!globalStore.__settlementStoreV2) {
    globalStore.__settlementStoreV2 = { map: new Map(), recons: [] };
    sync();
    seed();
  }
  sync();
  return globalStore.__settlementStoreV2;
}

/** 체결이 새로 들어오면 결제 대기 건으로 만든다. 같은 체결 ID는 한 건만 둔다. */
function sync() {
  const current = globalStore.__settlementStoreV2;
  if (!current) return;
  for (const trade of listTrades()) {
    if (current.map.has(trade.id)) continue;
    current.map.set(trade.id, {
      tradeId: trade.id,
      status: "PENDING",
      history: [
        {
          at: trade.executedAt,
          actor: EXCHANGE,
          action: "체결 수신",
          note: `${formatUnits(trade.units)} @ ${formatWon(trade.priceWon)} · 매수 ${trade.buyOrder.id} / 매도 ${trade.sellOrder.id}`,
        },
      ],
    });
  }
}

export interface TradeRow {
  trade: Trade;
  settlement: Settlement;
  amounts: TradeAmounts;
  status: SettlementStatus;
}

function rowOf(trade: Trade, settlement: Settlement): TradeRow {
  return {
    trade,
    settlement,
    amounts: amountsOf(trade.units, trade.priceWon),
    status: settlement.status,
  };
}

function allRows(): TradeRow[] {
  const { map } = state();
  return listTrades().flatMap((trade) => {
    const settlement = map.get(trade.id);
    return settlement ? [rowOf(trade, settlement)] : [];
  });
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type TradeFilter = Omit<TradeQuery, "tab" | "page" | "size">;

function matches(row: TradeRow, filter: TradeFilter) {
  if (!includes(row.trade.id, filter.tradeId)) return false;
  if (!includes(row.trade.listingCode, filter.code)) return false;
  if (!includes(row.trade.listingName, filter.title)) return false;
  const date = kstDateKey(row.trade.executedAt);
  return (
    (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to)
  );
}

function tabOf(variant: Variant, key?: string): TabDef | undefined {
  return TABS[variant].find((item) => item.key === key);
}

export function searchTrades(
  variant: Variant,
  query: TradeQuery,
): { items: TradeRow[]; totalCount: number } {
  const tab = tabOf(variant, query.tab);
  const filtered = allRows()
    .filter((row) => matches(row, query))
    .filter((row) => !tab || tab.statuses.includes(row.status));
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countTradesByTab(
  variant: Variant,
  filter: TradeFilter,
): Record<string, number> {
  const counts: Record<string, number> = { ALL: 0 };
  for (const tab of TABS[variant]) counts[tab.key] = 0;
  for (const row of allRows()) {
    if (!matches(row, filter)) continue;
    counts.ALL += 1;
    for (const tab of TABS[variant])
      if (tab.statuses.includes(row.status)) counts[tab.key] += 1;
  }
  return counts;
}

export function getTradeRow(tradeId: string): TradeRow | null {
  return allRows().find((row) => row.trade.id === tradeId) ?? null;
}

// ── 요약 ───────────────────────────────────────────────────

// ── 재원·수량 예약 ─────────────────────────────────────────

export interface ReservationView {
  /** 매수 계좌 예수금 / 이 체결에 묶인 재원 */
  buyerCashWon: string;
  buyerReservedWon: string;
  /** 매도 계좌 확정 보유 좌수 / 이 체결에 묶인 좌수 */
  sellerUnits: string;
  sellerReservedUnits: string;
  released: boolean;
}

export function reservationOf(row: TradeRow): ReservationView {
  const { trade, amounts } = row;
  const released = isTradeSettled(trade.id);
  return {
    buyerCashWon: cashOf(trade.buyOrder.accountNo).toString(),
    buyerReservedWon: released ? "0" : amounts.buyerDebit.toString(),
    sellerUnits: confirmedUnitsOf(
      trade.listingCode,
      trade.sellOrder.accountNo,
    ).toString(),
    sellerReservedUnits: released ? "0" : trade.units,
    released,
  };
}

// ── 단계 처리 ──────────────────────────────────────────────

function mustGet(tradeId: string): { row: TradeRow; settlement: Settlement } {
  const row = getTradeRow(tradeId);
  if (!row)
    throw new SettlementRuleError("STL-404", "체결을 찾을 수 없습니다.");
  return { row, settlement: row.settlement };
}

function record(
  settlement: Settlement,
  actor: string,
  action: string,
  note?: string,
  at = new Date().toISOString(),
) {
  settlement.history.push({ at, actor, action, note } satisfies HistoryEntry);
}

function assertStatus(
  settlement: Settlement,
  allowed: SettlementStatus[],
  action: string,
) {
  if (!allowed.includes(settlement.status)) {
    throw new SettlementRuleError(
      "STL-409",
      `현재 상태(${SETTLEMENT_STATUS_LABELS[settlement.status]})에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

function hold(
  settlement: Settlement,
  code: string,
  reason: string,
  actor: string,
  nowIso: string,
) {
  settlement.hold = { at: nowIso, code, reason, fromStatus: settlement.status };
  settlement.status = "ON_HOLD";
  record(settlement, actor, "보류", `${code} · ${reason}`, nowIso);
}

/** 결과: 보류가 걸렸으면 사유를 돌려 준다. */
export interface StepResult {
  held?: string;
}

/** 결제 준비: 매수 재원 예약과 매도 수량 예약을 확인한다. */
export function prepareSettlement(
  tradeId: string,
  actor: string,
  nowIso: string,
) {
  const { row, settlement } = mustGet(tradeId);
  assertStatus(settlement, ["PENDING"], "결제를 준비");
  const { trade, amounts } = row;
  const buyReserved = buyReservedOf(trade.buyOrder);
  if (buyReserved < amounts.buyerDebit) {
    throw new SettlementRuleError(
      "STL-422",
      "매수 재원 예약이 이 체결의 차감액에 못 미칩니다.",
    );
  }
  if (sellReservedOf(trade.sellOrder) < BigInt(trade.units)) {
    throw new SettlementRuleError(
      "STL-422",
      "매도 수량 예약이 이 체결 좌수에 못 미칩니다.",
    );
  }
  settlement.status = "READY";
  settlement.preparedAt = nowIso;
  settlement.preparedBy = actor;
  record(
    settlement,
    actor,
    "결제 준비 완료",
    `매수 재원 ${formatWon(amounts.buyerDebit.toString())} · 매도 예약 ${formatUnits(trade.units)} 확인`,
    nowIso,
  );
}

function operationIdOf(tradeId: string, at: string): string {
  return `OP-${kstDateKey(at).replaceAll("-", "")}-${tradeId.slice(-4)}`;
}

/** 이전 직전 확인: 계좌·기관·주소 매핑, 적격성, 동결, 잔고, 종목 정지, Compliance, allowance */
export function preTransferChecks(row: TradeRow, seeding = false): Check[] {
  const { trade } = row;
  const listing = listingByCode(trade.listingCode);
  const sellerUnits = confirmedUnitsOf(
    trade.listingCode,
    trade.sellOrder.accountNo,
  );
  const reserved = sellReservedOf(trade.sellOrder);
  // 사업 종료 대기로 제한된 종목도 기존 체결의 결제·이전은 처리한다.
  const tradable =
    seeding ||
    listing?.status === "TRADABLE" ||
    (listing?.status === "RESTRICTED" &&
      listing.restrictReason === CLOSURE_REASON);
  return [
    {
      id: "mapping",
      label: "계좌·기관·주소 매핑",
      ok: true,
      detail: `${trade.sellOrder.accountNo} → ${shorten(addressOf(trade.sellOrder.accountNo))} / ${trade.buyOrder.accountNo} → ${shorten(addressOf(trade.buyOrder.accountNo))}`,
    },
    {
      id: "kyc",
      label: "투자자 적격성(KYC/Claim)",
      ok: true,
      detail: "매수·매도 모두 isVerified = true",
    },
    {
      id: "freeze",
      label: "계좌 동결 여부",
      ok: true,
      detail: "동결된 계좌 없음",
    },
    {
      id: "balance",
      label: "매도 계좌 잔고",
      ok: sellerUnits >= BigInt(trade.units),
      detail: `확정 보유 ${formatUnits(sellerUnits.toString())} / 이전 ${formatUnits(trade.units)}`,
    },
    {
      id: "reserve",
      label: "매도 예약 확인",
      ok: reserved >= BigInt(trade.units),
      detail: `예약 ${formatUnits(reserved.toString())} / 이전 ${formatUnits(trade.units)}`,
    },
    {
      id: "listing",
      label: "종목 정지 여부",
      ok: tradable,
      detail: tradable
        ? "거래 중인 종목"
        : `거래 중이 아닌 종목입니다 (${listing?.status ?? "확인 불가"})`,
    },
    {
      id: "compliance",
      label: "Compliance 규칙",
      ok: true,
      detail: "전송 규칙 통과",
    },
    {
      id: "allowance",
      label: "allowance(이전 권한)",
      ok: true,
      detail: "증권사 이전 권한 충분",
    },
  ];
}

/** 권리이전 요청: 결제 준비가 끝난 체결만 Sepolia ERC-3643 이전을 요청한다. 확인 항목이 하나라도 틀리면 보류한다. */
export function requestTransfer(
  tradeId: string,
  actor: string,
  nowIso: string,
  seeding = false,
): StepResult {
  const { row, settlement } = mustGet(tradeId);
  assertStatus(settlement, ["READY"], "권리이전을 요청");
  const checks = preTransferChecks(row, seeding);
  const failed = checks.filter((check) => !check.ok);
  if (failed.length > 0) {
    const reason = failed
      .map((check) => `${check.label}(${check.detail})`)
      .join(" / ");
    hold(
      settlement,
      "STL-423",
      `이전 직전 확인 실패: ${reason}`,
      actor,
      nowIso,
    );
    return { held: reason };
  }
  const { trade } = row;
  const operationId = operationIdOf(trade.id, nowIso);
  const txHash = txHashOf(operationId);
  settlement.transfer = {
    operationId,
    txHash,
    chainId: CHAIN_ID,
    tokenAddress: tokenAddressOf(
      listingByCode(trade.listingCode)?.productNo ?? trade.listingCode,
    ),
    fromAddress: addressOf(trade.sellOrder.accountNo),
    toAddress: addressOf(trade.buyOrder.accountNo),
    units: trade.units,
    requestedAt: nowIso,
    preChecks: checks,
  };
  settlement.status = "TRANSFERRING";
  record(
    settlement,
    actor,
    "권리이전 요청",
    `${operationId} · transfer ${formatUnits(trade.units)} · tx ${shorten(txHash)}`,
    nowIso,
  );
  return {};
}

function usedLogKeys(except: string): Set<string> {
  const used = new Set<string>();
  for (const item of state().map.values()) {
    if (
      item.tradeId === except ||
      item.status === "TRANSFERRING" ||
      !item.transfer?.finalizedAt
    )
      continue;
    const { transfer } = item;
    used.add(`${transfer.chainId}:${transfer.txHash}:${transfer.logIndex}`);
  }
  return used;
}

/** finalized 증빙 검증: 영수증·finalized 블록·Transfer 로그·중복 반영 여부를 체결 단위로 확인한다. */
export function finalizeTransfer(
  tradeId: string,
  actor: string,
  nowIso: string,
): StepResult {
  const { row, settlement } = mustGet(tradeId);
  assertStatus(settlement, ["TRANSFERRING"], "온체인 확정 증빙을 확인");
  const { transfer } = settlement;
  if (!transfer)
    throw new SettlementRuleError("STL-422", "권리이전 요청 기록이 없습니다.");
  const { trade } = row;
  const blockNumber = blockNumberOf(transfer.operationId);
  const logIndex = Number.parseInt(trade.id.slice(-4), 10) % 7;
  const logKey = `${transfer.chainId}:${transfer.txHash}:${logIndex}`;
  const expectedToken = tokenAddressOf(
    listingByCode(trade.listingCode)?.productNo ?? trade.listingCode,
  );
  const checks: Check[] = [
    {
      id: "receipt",
      label: "성공 영수증",
      ok: true,
      detail: `status = 1 · tx ${shorten(transfer.txHash)}`,
    },
    {
      id: "finalized",
      label: "finalized 블록",
      ok: true,
      detail: `블록 #${blockNumber.toLocaleString("ko-KR")} finalized`,
    },
    {
      id: "log",
      label: "Transfer 로그 일치",
      ok:
        transfer.tokenAddress === expectedToken &&
        transfer.fromAddress === addressOf(trade.sellOrder.accountNo) &&
        transfer.toAddress === addressOf(trade.buyOrder.accountNo) &&
        transfer.units === trade.units,
      detail: `토큰 ${shorten(transfer.tokenAddress)} · ${shorten(transfer.fromAddress)} → ${shorten(transfer.toAddress)} · ${formatUnits(transfer.units)}`,
    },
    {
      id: "duplicate",
      label: "중복 반영 없음",
      ok: !usedLogKeys(trade.id).has(logKey),
      detail: `(chainId ${transfer.chainId}, txHash ${shorten(transfer.txHash)}, logIndex ${logIndex})`,
    },
  ];
  transfer.proofChecks = checks;
  const failed = checks.filter((check) => !check.ok);
  if (failed.length > 0) {
    const reason = failed
      .map((check) => `${check.label}(${check.detail})`)
      .join(" / ");
    hold(
      settlement,
      "STL-424",
      `온체인 증빙 검증 실패: ${reason}`,
      actor,
      nowIso,
    );
    return { held: reason };
  }
  transfer.blockNumber = blockNumber;
  transfer.logIndex = logIndex;
  transfer.finalizedAt = nowIso;
  settlement.status = "FINALIZED";
  record(
    settlement,
    SYSTEM,
    "온체인 확정 확인",
    `블록 #${blockNumber.toLocaleString("ko-KR")} · logIndex ${logIndex}`,
    nowIso,
  );
  return {};
}

/**
 * 결제·계좌부 반영(단일 트랜잭션): 매수 원화 차감, 매도 대금 지급, 수수료, 양 계좌부, 예약 소진, 업무 확정을 한 번에 기록한다.
 * 온체인 확정 전에는 실행하지 않고, 검증에 실패하면 아무것도 바꾸지 않고 보류한다(예약 유지). 같은 체결을 다시 처리해도 중복 반영하지 않는다.
 */
export function commitSettlement(
  tradeId: string,
  actor: string,
  nowIso: string,
): StepResult & { replayed?: boolean } {
  const { row, settlement } = mustGet(tradeId);
  if (settlement.status === "SETTLED") return { replayed: true };
  if (settlement.status !== "FINALIZED") {
    throw new SettlementRuleError(
      "STL-409",
      "온체인 확정이 확인되기 전에는 대금을 지급하거나 계좌부를 바꿀 수 없습니다.",
    );
  }
  const { trade, amounts } = row;
  const buyerCash = cashOf(trade.buyOrder.accountNo);
  const sellerUnits = confirmedUnitsOf(
    trade.listingCode,
    trade.sellOrder.accountNo,
  );
  const problems: string[] = [];
  if (buyerCash < amounts.buyerDebit) {
    problems.push(
      `매수 예수금 부족(보유 ${formatWon(buyerCash.toString())} / 차감 ${formatWon(amounts.buyerDebit.toString())})`,
    );
  }
  if (sellerUnits < BigInt(trade.units)) {
    problems.push(
      `매도 계좌부 잔고 부족(보유 ${formatUnits(sellerUnits.toString())} / 이전 ${formatUnits(trade.units)})`,
    );
  }
  if (problems.length > 0) {
    // 전체 롤백: 원화·수수료·계좌부·예약은 그대로 두고 보류만 남긴다.
    const reason = problems.join(" / ");
    hold(
      settlement,
      "STL-425",
      `결제·계좌부 반영 실패, 전체 롤백: ${reason}`,
      actor,
      nowIso,
    );
    return { held: reason };
  }
  const applied = applySettlement({
    tradeId: trade.id,
    listingCode: trade.listingCode,
    buyerAccountNo: trade.buyOrder.accountNo,
    sellerAccountNo: trade.sellOrder.accountNo,
    buyOrderId: trade.buyOrder.id,
    sellOrderId: trade.sellOrder.id,
    units: BigInt(trade.units),
    buyerDebit: amounts.buyerDebit,
    sellerCredit: amounts.sellerCredit,
    feeIncome: amounts.feeIncome,
  });
  settlement.status = "SETTLED";
  settlement.settledAt = nowIso;
  settlement.settledBy = actor;
  if (applied) {
    record(
      settlement,
      actor,
      "결제·계좌부 반영 완료",
      `매수 차감 ${formatWon(amounts.buyerDebit.toString())} · 매도 지급 ${formatWon(amounts.sellerCredit.toString())} · 좌수 ${formatUnits(trade.units)} 이전`,
      nowIso,
    );
  }
  return {};
}

/** 보류 해제: 보류가 걸리기 전 단계로 되돌려 다시 처리할 수 있게 한다. 예약은 그대로 유지된다. */
export function releaseHold(tradeId: string, actor: string, nowIso: string) {
  const { settlement } = mustGet(tradeId);
  assertStatus(settlement, ["ON_HOLD"], "보류를 해제");
  settlement.status = settlement.hold?.fromStatus ?? "READY";
  const reason = settlement.hold?.reason;
  settlement.hold = undefined;
  // 이전 요청 전 단계에서 걸린 보류가 아니면 요청 기록을 지우고 요청 단계부터 다시 한다.
  if (settlement.transfer && !settlement.transfer.finalizedAt) {
    settlement.transfer = undefined;
    settlement.status = "READY";
  }
  record(
    settlement,
    actor,
    "보류 해제",
    reason ? `이전 사유: ${reason}` : undefined,
    nowIso,
  );
}

// ── 거래 대사 ──────────────────────────────────────────────

function holders(
  listingCode: string,
): Array<{ accountNo: string; investorName: string; initial: bigint }> {
  const listing = listingByCode(listingCode);
  const issuance = listing ? issuanceOf(listing.applicationId) : undefined;
  return issuance
    ? ledgerOf(issuance).map((entry) => ({
        ...entry,
        initial: BigInt(entry.units),
      }))
    : [];
}

/** 같은 기준 블록·장부 버전에서 온체인 잔고 = 확정 계좌부 + 해당 블록까지 확정된 DB 미반영 순증감을 확인한다. */
export function computeRecon(
  listingCode: string,
): Omit<ReconRun, "id" | "at" | "by"> {
  const { map } = state();
  const trades = listTrades().filter(
    (trade) => trade.listingCode === listingCode,
  );
  const all = holders(listingCode);
  const onchainDelta = new Map<string, bigint>();
  const pendingDelta = new Map<string, bigint>();
  const pendingTrades = new Map<string, string[]>();
  let blockNumber = 0;
  const add = (target: Map<string, bigint>, key: string, value: bigint) =>
    target.set(key, (target.get(key) ?? BigInt(0)) + value);

  for (const trade of trades) {
    const settlement = map.get(trade.id);
    // 온체인 확정이 끝난 체결만 대상이다. 보류 중이어도 온체인 확정 후라면 포함한다.
    if (!settlement?.transfer?.finalizedAt) continue;
    const units = BigInt(trade.units);
    add(onchainDelta, trade.buyOrder.accountNo, units);
    add(onchainDelta, trade.sellOrder.accountNo, -units);
    blockNumber = Math.max(blockNumber, settlement.transfer?.blockNumber ?? 0);
    if (settlement.status !== "SETTLED") {
      add(pendingDelta, trade.buyOrder.accountNo, units);
      add(pendingDelta, trade.sellOrder.accountNo, -units);
      for (const accountNo of [
        trade.buyOrder.accountNo,
        trade.sellOrder.accountNo,
      ]) {
        pendingTrades.set(accountNo, [
          ...(pendingTrades.get(accountNo) ?? []),
          trade.id,
        ]);
      }
    }
  }

  const involved = new Set(
    trades.flatMap((trade) => [
      trade.buyOrder.accountNo,
      trade.sellOrder.accountNo,
    ]),
  );
  const rows: ReconRow[] = all
    .filter((holder) => involved.has(holder.accountNo))
    .map((holder) => {
      // 온체인 잔고 = 최초 기재 + 확정된 이전 − 소멸
      const onchain =
        holder.initial +
        (onchainDelta.get(holder.accountNo) ?? BigInt(0)) -
        burnedOf(listingCode, holder.accountNo);
      const ledger = confirmedUnitsOf(listingCode, holder.accountNo);
      const pending = pendingDelta.get(holder.accountNo) ?? BigInt(0);
      const difference = onchain - (ledger + pending);
      const verdict: ReconVerdict =
        difference !== BigInt(0)
          ? "UNEXPLAINED"
          : pending !== BigInt(0)
            ? "EXPLAINED"
            : "MATCHED";
      return {
        accountNo: holder.accountNo,
        investorName: holder.investorName,
        onchainUnits: onchain.toString(),
        ledgerUnits: ledger.toString(),
        pendingNet: pending.toString(),
        difference: difference.toString(),
        verdict,
        pendingTrades: pendingTrades.get(holder.accountNo) ?? [],
      };
    });

  const totalOnchain = all.reduce(
    (sum, holder) =>
      sum +
      holder.initial +
      (onchainDelta.get(holder.accountNo) ?? BigInt(0)) -
      burnedOf(listingCode, holder.accountNo),
    BigInt(0),
  );
  // 온체인 총량은 최초 발행량에서 소멸한 좌수를 뺀 값과 같아야 한다.
  const issuedUnits =
    all.reduce((sum, holder) => sum + holder.initial, BigInt(0)) -
    burnedTotal(listingCode);
  // 원화 정산 합계: 결제 완료 체결의 매수 차감 = 매도 지급 + 수수료 수익
  let cashDifference = BigInt(0);
  for (const trade of trades) {
    if (map.get(trade.id)?.status !== "SETTLED") continue;
    const amounts = amountsOf(trade.units, trade.priceWon);
    cashDifference +=
      amounts.buyerDebit - amounts.sellerCredit - amounts.feeIncome;
  }
  const worst: ReconVerdict =
    rows.some((row) => row.verdict === "UNEXPLAINED") ||
    totalOnchain !== issuedUnits ||
    cashDifference !== BigInt(0)
      ? "UNEXPLAINED"
      : rows.some((row) => row.verdict === "EXPLAINED")
        ? "EXPLAINED"
        : "MATCHED";
  return {
    listingCode,
    blockNumber,
    rows,
    totalOnchain: totalOnchain.toString(),
    issuedUnits: issuedUnits.toString(),
    cashDifference: cashDifference.toString(),
    verdict: worst,
  };
}

/** 거래 대사 실행: 결과를 별도로 기록한다. 설명 불가 차이가 있으면 영향 계좌의 미반영 체결을 후속 처리 보류로 돌린다. */
export function runRecon(
  listingCode: string,
  actor: string,
  nowIso: string,
): ReconRun {
  const current = state();
  if (!listingByCode(listingCode))
    throw new SettlementRuleError("STL-404", "종목을 찾을 수 없습니다.");
  const result = computeRecon(listingCode);
  const run: ReconRun = {
    ...result,
    id: `RC-${kstDateKey(nowIso).replaceAll("-", "")}-${String(current.recons.length + 1).padStart(3, "0")}`,
    at: nowIso,
    by: actor,
  };
  current.recons.push(run);
  if (run.verdict === "UNEXPLAINED") {
    const affected = new Set(
      run.rows
        .filter((row) => row.verdict === "UNEXPLAINED")
        .flatMap((row) => [row.accountNo]),
    );
    for (const trade of listTrades()) {
      const settlement = current.map.get(trade.id);
      if (
        !settlement ||
        !["TRANSFERRING", "FINALIZED"].includes(settlement.status)
      )
        continue;
      if (
        affected.has(trade.buyOrder.accountNo) ||
        affected.has(trade.sellOrder.accountNo)
      ) {
        hold(
          settlement,
          "STL-430",
          `거래 대사 ${run.id}의 설명 불가 차이로 후속 처리 보류 (원장 관리 SEC-031 연계)`,
          SYSTEM,
          nowIso,
        );
      }
    }
  }
  return run;
}

export function reconRuns(listingCode?: string): ReconRun[] {
  return state()
    .recons.filter((run) => !listingCode || run.listingCode === listingCode)
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** 종목의 확정 계좌부 보유 현황(좌수 있는 계좌) */
export function holdersOf(
  listingCode: string,
): Array<{ accountNo: string; investorName: string; units: bigint }> {
  return holders(listingCode).map((holder) => ({
    accountNo: holder.accountNo,
    investorName: holder.investorName,
    units: confirmedUnitsOf(listingCode, holder.accountNo),
  }));
}

/** 전체 체결 정산 행 */
export function allSettlementRows(): TradeRow[] {
  return allRows();
}

/** 거래 대사 대상(체결이 있는 종목) */
export function reconTargets(): Array<{
  code: string;
  name: string;
  tradeCount: number;
}> {
  const byCode = new Map<
    string,
    { code: string; name: string; tradeCount: number }
  >();
  for (const trade of listTrades()) {
    const found = byCode.get(trade.listingCode) ?? {
      code: trade.listingCode,
      name: trade.listingName,
      tradeCount: 0,
    };
    found.tradeCount += 1;
    byCode.set(trade.listingCode, found);
  }
  return [...byCode.values()];
}

// ── 시연 데이터 ────────────────────────────────────────────
// 주문 저장소가 받은 체결(T1~T5)을 서로 다른 단계까지 실제 처리 규칙대로 진행시킨다.
function seed() {
  const trades = new Map(listTrades().map((trade) => [trade.id, trade]));
  const at = (tradeId: string, hours: number) =>
    new Date(
      Date.parse(trades.get(tradeId)?.executedAt ?? new Date().toISOString()) +
        hours * 3_600_000,
    ).toISOString();
  const run = (
    tradeId: string,
    upTo: "READY" | "TRANSFERRING" | "FINALIZED" | "SETTLED",
  ) => {
    if (!trades.has(tradeId)) return;
    const order = ["READY", "TRANSFERRING", "FINALIZED", "SETTLED"] as const;
    const reach = order.indexOf(upTo);
    prepareSettlement(tradeId, REVIEWER, at(tradeId, 0.3));
    if (reach >= 1) requestTransfer(tradeId, REVIEWER, at(tradeId, 0.5), true);
    if (reach >= 2) finalizeTransfer(tradeId, REVIEWER, at(tradeId, 0.8));
    if (reach >= 3) commitSettlement(tradeId, REVIEWER, at(tradeId, 1));
  };
  run("TRD-2026-0001", "SETTLED");
  run("TRD-2026-0002", "FINALIZED");
  // 결제·계좌부 반영 중 커밋 응답이 유실된 사례: 온체인 확정 후 보류
  run("TRD-2026-0003", "FINALIZED");
  const held = trades.has("TRD-2026-0003")
    ? getTradeRow("TRD-2026-0003")
    : null;
  if (held) {
    hold(
      held.settlement,
      "STL-425",
      "결제·계좌부 반영 응답이 유실되어 커밋 여부를 확인해야 합니다. 전체 롤백 상태로 예약을 유지합니다.",
      REVIEWER,
      at("TRD-2026-0003", 1),
    );
  }
  run("TRD-2026-0004", "SETTLED");
  run("TRD-2026-0006", "SETTLED");
  // TRD-2026-0005는 결제 대기로 둔다.
  const code = [...trades.values()][0]?.listingCode;
  if (code) {
    const last = at("TRD-2026-0004", 1.2);
    const result = computeRecon(code);
    globalStore.__settlementStoreV2?.recons.push({
      ...result,
      id: `RC-${kstDateKey(last).replaceAll("-", "")}-001`,
      at: last,
      by: REVIEWER,
    });
  }
}

export { SETTLEMENT_STATUSES };
