import { z } from "zod";
import {
  addAmount,
  addUnits,
  amountChange,
  orderAmounts,
  remainingPositionCost,
  scaleUnits,
} from "@/shared/lib/money";
import { emptyPayouts, paidDistributions } from "./payoutDemo";
import type { DemoPayouts } from "./payoutDemo";

export type OrderSide = "order" | "sell";

const orderSchema = z.object({
  id: z.string().uuid(),
  productId: z.string(),
  side: z.enum(["order", "sell"]),
  quantity: z.string().regex(/^[1-9]\d{0,5}$/),
  unitPrice: z.string().regex(/^[1-9]\d{0,18}$/),
  at: z.number().finite(),
});

export type DemoOrder = z.infer<typeof orderSchema>;
export type OrderDraft = Omit<DemoOrder, "at">;
export type OrderRejection =
  "INSUFFICIENT_CASH" | "INSUFFICIENT_QUANTITY" | "RIGHTS_EXTINGUISHED";
export type OrderResult =
  { receipt: DemoOrder } | { rejection: OrderRejection };

const storageKey = "mts.demo.orders";
const zero = BigInt(0);
const initialCash = BigInt(10_000_000);

export function readDemoOrders(): DemoOrder[] {
  const stored = sessionStorage.getItem(storageKey);
  if (!stored) return [];
  try {
    const result = orderSchema.array().safeParse(JSON.parse(stored));
    return result.success ? result.data : [];
  } catch (error) {
    if (error instanceof SyntaxError) return [];
    throw error;
  }
}

export function writeDemoOrders(orders: DemoOrder[]) {
  sessionStorage.setItem(storageKey, JSON.stringify(orders));
}

export type DemoPosition = { quantity: bigint; cost: bigint };

export function readDemoAccount(
  orders: DemoOrder[],
  offeringBalances = { reserved: zero, paid: zero },
  payouts: DemoPayouts = emptyPayouts,
) {
  let cash = initialCash;
  const holdings = new Map<string, DemoPosition>();
  for (const order of [...orders].reverse()) {
    const quantity = BigInt(order.quantity);
    const held = holdings.get(order.productId) ?? {
      quantity: zero,
      cost: zero,
    };
    const { total, requiredCash, proceeds } = orderAmounts(
      quantity,
      BigInt(order.unitPrice),
    );
    if (order.side === "order") {
      cash = amountChange(cash, requiredCash);
      holdings.set(order.productId, {
        quantity: addUnits(held.quantity, quantity),
        cost: addAmount(held.cost, total),
      });
    } else {
      cash = addAmount(cash, proceeds);
      const remaining = amountChange(held.quantity, quantity);
      if (remaining > zero) {
        holdings.set(order.productId, {
          quantity: remaining,
          cost: remainingPositionCost(held.cost, held.quantity, remaining),
        });
      } else {
        holdings.delete(order.productId);
      }
    }
  }
  const extinguished = new Set(
    payouts.extinguishments.map((row) => row.securityId),
  );
  for (const securityId of extinguished) holdings.delete(securityId);
  cash = addAmount(
    amountChange(cash, offeringBalances.paid),
    paidDistributions(payouts),
  );
  const availableCash = amountChange(cash, offeringBalances.reserved);
  return {
    cash,
    holdings,
    extinguished,
    availableCash,
    reservedCash: offeringBalances.reserved,
    paidCash: offeringBalances.paid,
    withdrawableCash: scaleUnits(availableCash, BigInt(90)),
  };
}

export function checkDemoOrder(
  account: ReturnType<typeof readDemoAccount>,
  draft: Pick<OrderDraft, "productId" | "side" | "quantity" | "unitPrice">,
) {
  const quantity = BigInt(draft.quantity);
  const amounts = orderAmounts(quantity, BigInt(draft.unitPrice));
  const availableQuantity =
    account.holdings.get(draft.productId)?.quantity ?? zero;
  let rejection: OrderRejection | undefined;
  if (account.extinguished.has(draft.productId)) {
    rejection = "RIGHTS_EXTINGUISHED";
  } else if (
    draft.side === "order" &&
    amounts.requiredCash > account.availableCash
  ) {
    rejection = "INSUFFICIENT_CASH";
  } else if (draft.side === "sell" && quantity > availableQuantity) {
    rejection = "INSUFFICIENT_QUANTITY";
  }
  return { ...amounts, availableQuantity, rejection };
}
