import { useRef, useState } from "react";
import { useOfferingDemo } from "@/features/offering/hooks/offeringContext";
import { offeringBalances } from "@/features/offering/mocks/offerings";
import {
  checkDemoOrder,
  readDemoAccount,
  readDemoOrders,
  writeDemoOrders,
} from "../mocks/orderDemo";
import type { DemoOrder, OrderDraft, OrderResult } from "../mocks/orderDemo";
import {
  advancePayouts,
  readDemoPayouts,
  writeDemoPayouts,
} from "../mocks/payoutDemo";
import type { PayoutAction } from "../mocks/payoutDemo";

export function useOrderDemo() {
  const [orders, setOrders] = useState(readDemoOrders);
  const current = useRef(orders);
  const [payouts, setPayouts] = useState(readDemoPayouts);
  const currentPayouts = useRef(payouts);
  const { items, applications } = useOfferingDemo();
  const obligations = offeringBalances(items, applications);
  const account = readDemoAccount(orders, obligations, payouts);

  function applyPayout(action: PayoutAction) {
    const before = currentPayouts.current;
    const { holdings } = readDemoAccount(current.current, obligations, before);
    const result = advancePayouts(before, action, holdings, Date.now());
    if ("error" in result) return result.error;
    writeDemoPayouts(result.next);
    currentPayouts.current = result.next;
    setPayouts(result.next);
  }

  function submit(draft: OrderDraft): OrderResult {
    const existing = current.current.find((order) => order.id === draft.id);
    if (existing) return { receipt: existing };

    const { rejection } = checkDemoOrder(
      readDemoAccount(current.current, obligations, currentPayouts.current),
      draft,
    );
    if (rejection) return { rejection };

    const receipt: DemoOrder = { ...draft, at: Date.now() };
    const next = [receipt, ...current.current];
    writeDemoOrders(next);
    current.current = next;
    setOrders(next);
    return { receipt };
  }

  return { orders, account, submit, payouts, applyPayout };
}
