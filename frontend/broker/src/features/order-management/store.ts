// 주문·체결 저장소(Mock). 거래 가능한 종목에만 주문을 받고, 체결은 거래소 응답(receiveFill)으로 들어온다.
// 실제 연동 시 주문 접수는 MTS 주문 API로, 체결 수신(receiveFill)은 거래소가 보내는 체결 API 수신 처리로 바꾼다.
import { getApplication } from "@/features/applications/store";
import type { Application } from "@/features/applications/types";
import { allListings, listingByCode } from "@/features/listing-support/store";
import { TRADABLE_ACTION } from "@/features/listing-support/types";
import {
  SEED_SETTLED_APPLICATION,
  SEED_SETTLED_APPLICATIONS,
} from "@/features/subscriptions/store";
import { issuanceOf, ledgerOf } from "@/features/token-issuance/store";
import {
  cashOf,
  isTradeSettled,
  settledUnitsOf,
  unitsDeltaOf,
} from "@/features/trade-settlement/balances";
import { amountsOf, reserveOf } from "@/features/trade-settlement/calc";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import {
  ORDER_STATUSES,
  SIDE_LABELS,
  isSide,
  type Fill,
  type Order,
  type OrderQuery,
  type OrderStatus,
  type Side,
} from "./types";

export class OrderRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const SYSTEM = "시스템";
const EXCHANGE = "거래소";
const POSITIVE_INTEGER = /^[1-9][0-9]{0,17}$/;

const globalStore = globalThis as typeof globalThis & {
  __orderStoreV3?: Map<string, Order>;
  /** Idempotency-Key → 주문번호. 같은 요청이 다시 와도 주문을 한 번만 만든다. */
  __orderKeysV3?: Map<string, string>;
};

function keys(): Map<string, string> {
  globalStore.__orderKeysV3 ??= new Map();
  return globalStore.__orderKeysV3;
}

function store(): Map<string, Order> {
  if (!globalStore.__orderStoreV3) {
    globalStore.__orderStoreV3 = new Map();
    seedOrders();
  }
  return globalStore.__orderStoreV3;
}

// ── 계산 ───────────────────────────────────────────────────

export function filledUnitsOf(order: Order): bigint {
  return order.fills.reduce((sum, fill) => sum + BigInt(fill.units), BigInt(0));
}

export function remainingUnitsOf(order: Order): bigint {
  return (
    BigInt(order.units) - filledUnitsOf(order) - BigInt(order.cancelledUnits)
  );
}

export function statusOf(order: Order): OrderStatus {
  if (BigInt(order.cancelledUnits) > BigInt(0)) return "CANCELLED";
  const filled = filledUnitsOf(order);
  if (filled >= BigInt(order.units)) return "FILLED";
  return filled > BigInt(0) ? "PARTIAL" : "RECEIVED";
}

/** 체결금액 합계 */
export function filledAmountOf(order: Order): bigint {
  return order.fills.reduce(
    (sum, fill) => sum + BigInt(fill.units) * BigInt(fill.priceWon),
    BigInt(0),
  );
}

/** 평균 체결가(원 미만 반올림). 체결이 없으면 null */
export function averagePriceOf(order: Order): string | null {
  const filled = filledUnitsOf(order);
  if (filled === BigInt(0)) return null;
  const amount = filledAmountOf(order);
  return ((amount * BigInt(2) + filled) / (filled * BigInt(2))).toString();
}

/** 결제 예정일은 마지막 체결일의 다음 날(T+1)이다. */
export function settlementDateOf(order: Order): string | null {
  const last = order.fills.at(-1);
  if (!last) return null;
  const next = new Date(
    Date.parse(`${kstDateKey(last.at)}T00:00:00Z`) + 86_400_000,
  );
  return next.toISOString().slice(0, 10);
}

// ── 조회 ───────────────────────────────────────────────────

export interface OrderRow {
  order: Order;
  application: Application;
  listingName: string;
  status: OrderStatus;
}

function toRow(order: Order): OrderRow | null {
  const application = getApplication(order.applicationId);
  const listing = listingByCode(order.listingCode);
  return application && listing
    ? { order, application, listingName: listing.name, status: statusOf(order) }
    : null;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type OrderFilter = Omit<OrderQuery, "status" | "page" | "size">;

function matches(row: OrderRow, filter: OrderFilter) {
  if (!includes(row.order.id, filter.orderNo)) return false;
  if (!includes(row.order.listingCode, filter.code)) return false;
  if (!includes(row.listingName, filter.title)) return false;
  if (filter.side && row.order.side !== filter.side) return false;
  const date = kstDateKey(row.order.orderedAt);
  return (
    (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to)
  );
}

function allRows(): OrderRow[] {
  return [...store().values()]
    .map(toRow)
    .filter((row): row is OrderRow => row !== null);
}

export function searchOrders(query: OrderQuery): {
  items: OrderRow[];
  totalCount: number;
} {
  const filtered = allRows()
    .filter((row) => matches(row, query))
    .filter((row) => !query.status || row.status === query.status)
    .sort((a, b) => b.order.id.localeCompare(a.order.id));
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countOrdersByStatus(
  filter: OrderFilter,
): Record<OrderStatus | "ALL", number> {
  const counts = Object.fromEntries(
    [...ORDER_STATUSES, "ALL"].map((key) => [key, 0]),
  ) as Record<OrderStatus | "ALL", number>;
  for (const row of allRows()) {
    if (!matches(row, filter)) continue;
    counts[row.status] += 1;
    counts.ALL += 1;
  }
  return counts;
}

export function getOrderRow(id: string): OrderRow | null {
  return allRows().find((row) => row.order.id === id) ?? null;
}

// ── 예약 · 가용 수량 ───────────────────────────────────────

/** 확정 계좌부 보유 좌수 = 최초 기재 + 결제 확정으로 바뀐 좌수 */
export function confirmedUnitsOf(
  listingCode: string,
  accountNo: string,
): bigint {
  const listing = listingByCode(listingCode);
  const issuance = listing ? issuanceOf(listing.applicationId) : undefined;
  const holding = issuance
    ? ledgerOf(issuance).find((entry) => entry.accountNo === accountNo)
    : undefined;
  return holding
    ? BigInt(holding.units) + unitsDeltaOf(listingCode, accountNo)
    : BigInt(0);
}

/** 매도 예약 좌수: 미체결 잔량과 체결 후 결제가 확정되지 않은 좌수. 취소분과 결제 확정분은 풀린다. */
export function sellReservedOf(order: Order): bigint {
  const reserved =
    BigInt(order.units) -
    BigInt(order.cancelledUnits) -
    settledUnitsOf(order.id);
  return reserved > BigInt(0) ? reserved : BigInt(0);
}

/** 매수 예약금: 미체결 잔량은 주문 단가 기준, 체결 후 결제 전 체결은 체결 금액(수수료 포함) 기준이다. */
export function buyReservedOf(order: Order): bigint {
  const open = remainingUnitsOf(order);
  let reserved =
    open > BigInt(0) ? reserveOf(open, BigInt(order.priceWon)) : BigInt(0);
  for (const fill of order.fills) {
    if (!isTradeSettled(fill.id))
      reserved += amountsOf(fill.units, fill.priceWon).buyerDebit;
  }
  return reserved;
}

/** 투자자의 매도 가능 수량 = 확정 보유 좌수 − 매도 예약 좌수 */
export function sellableUnits(listingCode: string, accountNo: string): bigint {
  const reserved = [...store().values()]
    .filter(
      (order) =>
        order.listingCode === listingCode &&
        order.accountNo === accountNo &&
        order.side === "SELL",
    )
    .reduce((sum, order) => sum + sellReservedOf(order), BigInt(0));
  return confirmedUnitsOf(listingCode, accountNo) - reserved;
}

/** 투자자의 가용 예수금 = 예수금 − 매수 예약금 */
export function availableCashOf(accountNo: string): bigint {
  const reserved = [...store().values()]
    .filter((order) => order.accountNo === accountNo && order.side === "BUY")
    .reduce((sum, order) => sum + buyReservedOf(order), BigInt(0));
  return cashOf(accountNo) - reserved;
}

// ── 주문 처리 ──────────────────────────────────────────────

function nextOrderId(): string {
  const used = [...store().keys()].map(
    (key) => Number.parseInt(key.slice(-4), 10) || 0,
  );
  return `ORD-2026-${String(Math.max(0, ...used) + 1).padStart(4, "0")}`;
}

function record(
  order: Order,
  actor: string,
  action: string,
  note?: string,
  at = new Date().toISOString(),
) {
  order.history.push({ at, actor, action, note });
}

/**
 * 주문 접수(MTS 주문 API가 호출): 거래 가능한 종목의 유효한 투자자 계좌에서만 받는다.
 * 같은 Idempotency-Key로 다시 오면 새 주문을 만들지 않고 처음 주문을 돌려준다.
 */
export function placeOrder(
  input: {
    listingCode: string;
    accountNo: string;
    side: string;
    units: string;
    priceWon: string;
  },
  nowIso: string,
  idempotencyKey?: string,
  /** 시연 데이터 생성용: 종목의 현재 거래 상태 검사를 건너뛴다. */
  seeding = false,
): { order: Order; replayed: boolean } {
  if (idempotencyKey) {
    const existingId = keys().get(idempotencyKey);
    const existing = existingId ? store().get(existingId) : undefined;
    if (existing) return { order: existing, replayed: true };
  }
  if (!isSide(input.side))
    throw new OrderRuleError("ORD-001", "주문 구분이 올바르지 않습니다.");
  if (!POSITIVE_INTEGER.test(input.units))
    throw new OrderRuleError(
      "ORD-002",
      "주문 수량은 1좌 이상의 정수로 입력해 주세요.",
    );
  if (!POSITIVE_INTEGER.test(input.priceWon))
    throw new OrderRuleError(
      "ORD-003",
      "주문 단가는 1원 이상의 정수로 입력해 주세요.",
    );

  const listing = listingByCode(input.listingCode);
  if (!listing) throw new OrderRuleError("ORD-404", "종목을 찾을 수 없습니다.");
  if (!seeding && listing.status !== "TRADABLE") {
    throw new OrderRuleError(
      "ORD-409",
      "거래 가능한 종목이 아닙니다. 발행이 완료되어 거래 가능 상태인 종목만 주문할 수 있습니다.",
    );
  }
  const issuance = issuanceOf(listing.applicationId);
  const account = issuance
    ? ledgerOf(issuance).find((entry) => entry.accountNo === input.accountNo)
    : undefined;
  if (!account)
    throw new OrderRuleError("ORD-422", "유효한 투자자 계좌가 아닙니다.");

  if (input.side === "SELL") {
    const sellable = sellableUnits(input.listingCode, input.accountNo);
    if (BigInt(input.units) > sellable) {
      throw new OrderRuleError(
        "ORD-423",
        `매도 가능 수량을 넘었습니다. 가능 ${formatUnits(sellable.toString())}`,
      );
    }
  }

  if (input.side === "BUY") {
    const need = reserveOf(BigInt(input.units), BigInt(input.priceWon));
    const available = availableCashOf(input.accountNo);
    if (need > available) {
      throw new OrderRuleError(
        "ORD-425",
        `가용 예수금이 부족합니다. 필요 ${formatWon(need.toString())} / 가용 ${formatWon(available.toString())}`,
      );
    }
  }

  const order: Order = {
    id: nextOrderId(),
    listingCode: input.listingCode,
    applicationId: listing.applicationId,
    side: input.side,
    units: input.units,
    priceWon: input.priceWon,
    accountNo: input.accountNo,
    investorName: account.investorName,
    orderedAt: nowIso,
    fills: [],
    cancelledUnits: "0",
    history: [],
  };
  record(
    order,
    account.investorName,
    "주문 접수",
    `${SIDE_LABELS[input.side]} ${formatUnits(input.units)} @ ${formatWon(input.priceWon)}`,
    nowIso,
  );
  record(
    order,
    SYSTEM,
    "주문 유효성 검증 완료",
    "거래 가능 종목 · 유효 계좌",
    nowIso,
  );
  store().set(order.id, order);
  if (idempotencyKey) keys().set(idempotencyKey, order.id);
  return { order, replayed: false };
}

function mustGet(id: string): Order {
  const order = store().get(id);
  if (!order) throw new OrderRuleError("ORD-404", "주문을 찾을 수 없습니다.");
  return order;
}

/** 거래소 체결 수신. 같은 체결 ID는 한 번만 반영하고, 주문 잔량을 넘는 체결은 받지 않는다. */
export function receiveFill(
  orderId: string,
  input: { fillId: string; units: string; priceWon: string },
  nowIso: string,
): { replayed: boolean } {
  const order = mustGet(orderId);
  if (order.fills.some((fill) => fill.id === input.fillId))
    return { replayed: true };
  if (!POSITIVE_INTEGER.test(input.units))
    throw new OrderRuleError(
      "ORD-002",
      "체결 수량은 1좌 이상의 정수로 입력해 주세요.",
    );
  if (!POSITIVE_INTEGER.test(input.priceWon))
    throw new OrderRuleError(
      "ORD-003",
      "체결 가격은 1원 이상의 정수로 입력해 주세요.",
    );
  if (BigInt(order.cancelledUnits) > BigInt(0))
    throw new OrderRuleError(
      "ORD-409",
      "취소된 주문에는 체결을 받을 수 없습니다.",
    );
  const remaining = remainingUnitsOf(order);
  if (BigInt(input.units) > remaining) {
    throw new OrderRuleError(
      "ORD-424",
      `체결 수량이 주문 잔량(${formatUnits(remaining.toString())})을 넘습니다.`,
    );
  }
  order.fills.push({
    id: input.fillId,
    units: input.units,
    priceWon: input.priceWon,
    at: nowIso,
  });
  const done = remainingUnitsOf(order) === BigInt(0);
  record(
    order,
    EXCHANGE,
    done ? "매매 체결 완료" : "부분 체결",
    `${formatUnits(input.units)} @ ${formatWon(input.priceWon)} · ${input.fillId}`,
    nowIso,
  );
  return { replayed: false };
}

export interface TradeInput {
  tradeId: string;
  buyOrderId: string;
  sellOrderId: string;
  units: string;
  priceWon: string;
}

/**
 * 거래소 체결 수신(매수·매도 주문 한 쌍). 체결 ID는 한 번만 반영하고,
 * 종목·가격 조건이 맞지 않거나 어느 한쪽 주문 잔량을 넘는 체결은 두 주문 모두에 반영하지 않는다.
 */
export function receiveTrade(
  input: TradeInput,
  nowIso: string,
): { replayed: boolean } {
  const buy = mustGet(input.buyOrderId);
  const sell = mustGet(input.sellOrderId);
  const existing =
    buy.fills.find((fill) => fill.id === input.tradeId) ??
    sell.fills.find((fill) => fill.id === input.tradeId);
  if (existing) {
    const same =
      buy.fills.some(
        (fill) => fill.id === input.tradeId && fill.counterOrderId === sell.id,
      ) &&
      sell.fills.some(
        (fill) => fill.id === input.tradeId && fill.counterOrderId === buy.id,
      );
    if (!same)
      throw new OrderRuleError(
        "ORD-409",
        "같은 체결 ID가 다른 주문에 이미 반영되어 있습니다.",
      );
    return { replayed: true };
  }
  if (buy.side !== "BUY" || sell.side !== "SELL")
    throw new OrderRuleError(
      "ORD-001",
      "매수 주문과 매도 주문이 한 쌍이어야 합니다.",
    );
  if (buy.listingCode !== sell.listingCode)
    throw new OrderRuleError("ORD-426", "두 주문의 종목이 다릅니다.");
  if (buy.accountNo === sell.accountNo)
    throw new OrderRuleError("ORD-427", "같은 계좌끼리는 체결할 수 없습니다.");
  if (!POSITIVE_INTEGER.test(input.units))
    throw new OrderRuleError(
      "ORD-002",
      "체결 수량은 1좌 이상의 정수로 입력해 주세요.",
    );
  if (!POSITIVE_INTEGER.test(input.priceWon))
    throw new OrderRuleError(
      "ORD-003",
      "체결 가격은 1원 이상의 정수로 입력해 주세요.",
    );
  if (
    BigInt(input.priceWon) > BigInt(buy.priceWon) ||
    BigInt(input.priceWon) < BigInt(sell.priceWon)
  ) {
    throw new OrderRuleError(
      "ORD-428",
      "체결 가격이 매수·매도 주문 가격 조건을 벗어났습니다.",
    );
  }
  for (const order of [buy, sell]) {
    if (BigInt(order.cancelledUnits) > BigInt(0))
      throw new OrderRuleError(
        "ORD-409",
        `취소된 주문(${order.id})에는 체결을 받을 수 없습니다.`,
      );
    const remaining = remainingUnitsOf(order);
    if (BigInt(input.units) > remaining) {
      throw new OrderRuleError(
        "ORD-424",
        `체결 수량이 주문 ${order.id}의 잔량(${formatUnits(remaining.toString())})을 넘습니다.`,
      );
    }
  }
  const note = `${formatUnits(input.units)} @ ${formatWon(input.priceWon)} · ${input.tradeId}`;
  for (const [order, counter] of [
    [buy, sell],
    [sell, buy],
  ] as const) {
    order.fills.push({
      id: input.tradeId,
      counterOrderId: counter.id,
      units: input.units,
      priceWon: input.priceWon,
      at: nowIso,
    });
    const done = remainingUnitsOf(order) === BigInt(0);
    record(
      order,
      EXCHANGE,
      done ? "매매 체결 완료" : "부분 체결",
      note,
      nowIso,
    );
  }
  return { replayed: false };
}

/** MTS에서 투자자가 낸 주문 정정 요청을 반영한다. 체결이 시작되기 전의 주문만 수량·단가를 고칠 수 있다. */
export function amendOrder(
  id: string,
  input: { units: string; priceWon: string },
  nowIso: string,
) {
  const order = mustGet(id);
  const actor = order.investorName;
  if (statusOf(order) !== "RECEIVED")
    throw new OrderRuleError(
      "ORD-409",
      "체결이 시작되었거나 취소된 주문은 정정할 수 없습니다.",
    );
  if (
    !POSITIVE_INTEGER.test(input.units) ||
    !POSITIVE_INTEGER.test(input.priceWon)
  ) {
    throw new OrderRuleError(
      "ORD-002",
      "수량과 단가는 1 이상의 정수로 입력해 주세요.",
    );
  }
  if (order.side === "SELL") {
    const sellable =
      sellableUnits(order.listingCode, order.accountNo) + BigInt(order.units);
    if (BigInt(input.units) > sellable) {
      throw new OrderRuleError(
        "ORD-423",
        `매도 가능 수량을 넘었습니다. 가능 ${formatUnits(sellable.toString())}`,
      );
    }
  }
  const before = `${formatUnits(order.units)} @ ${formatWon(order.priceWon)}`;
  order.units = input.units;
  order.priceWon = input.priceWon;
  record(
    order,
    actor,
    "주문 정정",
    `MTS 요청 · ${before} → ${formatUnits(input.units)} @ ${formatWon(input.priceWon)}`,
    nowIso,
  );
}

/** MTS에서 투자자가 낸 주문 취소 요청을 반영한다. 체결되지 않은 잔량만 취소하며, 이미 체결된 수량은 그대로 둔다. */
export function cancelOrder(id: string, nowIso: string) {
  const order = mustGet(id);
  const actor = order.investorName;
  const status = statusOf(order);
  if (status === "FILLED" || status === "CANCELLED")
    throw new OrderRuleError(
      "ORD-409",
      "체결 완료되었거나 이미 취소된 주문입니다.",
    );
  const remaining = remainingUnitsOf(order);
  order.cancelledUnits = (BigInt(order.cancelledUnits) + remaining).toString();
  record(
    order,
    actor,
    "주문 취소",
    `MTS 요청 · 잔량 ${formatUnits(remaining.toString())} 취소 · 체결 ${formatUnits(filledUnitsOf(order).toString())} 유지`,
    nowIso,
  );
}

// ── 시연 데이터 ────────────────────────────────────────────
// 거래 중인 종목에 다자간·부분체결 사례를 만든다. 실제 접수·체결 규칙(placeOrder·receiveTrade)을 그대로 거친다.
function seedOrders() {
  for (const applicationId of SEED_SETTLED_APPLICATIONS)
    seedOrdersOf(applicationId);
}

function seedOrdersOf(applicationId: string) {
  const listing = allListings().find(
    (item) =>
      item.applicationId === applicationId &&
      item.history.some((entry) => entry.action === TRADABLE_ACTION),
  );
  const tradingAt = listing?.history.find(
    (entry) => entry.action === TRADABLE_ACTION,
  )?.at;
  if (!listing || !tradingAt) return;
  const issuance = issuanceOf(listing.applicationId);
  if (!issuance) return;
  const accounts = ledgerOf(issuance).map((entry) => entry.accountNo);
  if (accounts.length < 8) return;
  const hour = (h: number) =>
    new Date(Date.parse(tradingAt) + h * 3_600_000).toISOString();
  const place = (
    side: Side,
    account: number,
    units: number,
    priceWon: number,
    h: number,
  ) =>
    placeOrder(
      {
        listingCode: listing.code,
        accountNo: accounts[account],
        side,
        units: String(units),
        priceWon: String(priceWon),
      },
      hour(h),
      `seed-${listing.code}-${side}-${account}-${units}`,
      true,
    ).order.id;
  const trade = (
    seq: number,
    buyId: string,
    sellId: string,
    units: number,
    priceWon: number,
    h: number,
  ) =>
    receiveTrade(
      {
        tradeId: `TRD-2026-${String(seq).padStart(4, "0")}`,
        buyOrderId: buyId,
        sellOrderId: sellId,
        units: String(units),
        priceWon: String(priceWon),
      },
      hour(h),
    );

  if (applicationId !== SEED_SETTLED_APPLICATION) {
    // 발행가(1좌 10,000원) 그대로 체결: 정산 완료 1건(20좌), 결제 대기 1건(10좌)
    const settledSell = place("SELL", 0, 20, 10_000, 1);
    const settledBuy = place("BUY", 1, 20, 10_000, 1.2);
    trade(6, settledBuy, settledSell, 20, 10_000, 1.5);
    const pendingSell = place("SELL", 2, 10, 10_000, 2);
    const pendingBuy = place("BUY", 3, 10, 10_000, 2.2);
    trade(7, pendingBuy, pendingSell, 10, 10_000, 2.5);
    return;
  }
  // 다자간: A가 50좌 매도 → T1 A→B 10좌, T2 A→C 15좌, 잔여 25좌 취소, T3 D→B 5좌
  const aSell = place("SELL", 0, 50, 12_000, 1);
  const bBuy = place("BUY", 1, 15, 12_000, 1.2);
  const cBuy = place("BUY", 2, 15, 12_000, 1.4);
  const dSell = place("SELL", 3, 5, 12_000, 1.6);
  trade(1, bBuy, aSell, 10, 12_000, 2);
  trade(2, cBuy, aSell, 15, 12_000, 2.5);
  trade(3, bBuy, dSell, 5, 12_000, 3);
  cancelOrder(aSell, hour(3.5));
  // 단일 체결: E→F 3좌 (12,000원 × 3좌 = 36,000원, 편도 수수료 72원)
  const eSell = place("SELL", 4, 3, 12_000, 4);
  const fBuy = place("BUY", 5, 3, 12_000, 4.2);
  trade(4, fBuy, eSell, 3, 12_000, 4.5);
  // 최근 체결: G→H 5좌 (결제 대기)
  const gSell = place("SELL", 6, 5, 11_800, 5);
  const hBuy = place("BUY", 7, 5, 12_000, 5.2);
  trade(5, hBuy, gSell, 5, 11_900, 5.5);
}

/**
 * 사업 종료 대기 진입 시 미체결 주문을 정리한다. 이미 체결된 수량은 그대로 두고 남은 잔량만 취소하며,
 * 취소된 잔량의 예약은 함께 풀린다. 취소한 주문번호를 돌려준다.
 */
export function cancelOpenOrdersForClosure(
  listingCode: string,
  nowIso: string,
): string[] {
  const cancelled: string[] = [];
  for (const order of store().values()) {
    if (order.listingCode !== listingCode) continue;
    const remaining = remainingUnitsOf(order);
    if (remaining <= BigInt(0)) continue;
    order.cancelledUnits = (
      BigInt(order.cancelledUnits) + remaining
    ).toString();
    record(
      order,
      SYSTEM,
      "주문 취소",
      `사업 종료 대기 · 잔량 ${formatUnits(remaining.toString())} 취소 · 예약 해제 · 체결 ${formatUnits(filledUnitsOf(order).toString())} 유지`,
      nowIso,
    );
    cancelled.push(order.id);
  }
  return cancelled;
}

/** 저장된 주문 전체(체결 정산이 체결을 찾는 데 쓴다) */
export function allOrders(): Order[] {
  return [...store().values()];
}

export { SIDES } from "./types";
export type { Fill, Side };
