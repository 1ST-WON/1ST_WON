import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { z } from "zod";
import { amountForUnits } from "@/shared/lib/money";
import {
  readDemoAccount,
  readDemoOrders,
} from "@/features/trading/mocks/orderDemo";
import { readDemoPayouts } from "@/features/trading/mocks/payoutDemo";
import { OfferingDemoContext } from "../hooks/offeringContext";
import type {
  Acknowledgement,
  ApplicationResult,
} from "../hooks/offeringContext";
import { listOfferings, offeringBalances } from "../mocks/offerings";
import type { DemoApplication, OfferingId } from "../mocks/offerings";

const storageKey = "mts.demo.subscriptions";
const storageSchema = z.array(
  z.object({
    productId: z.enum(["WO101", "WO202", "WO303", "WO404"]),
    quantity: z.string().regex(/^[1-9]\d{0,5}$/),
    at: z.number().finite(),
    settled: z.boolean(),
  }),
);

function loadApplications() {
  const stored = sessionStorage.getItem(storageKey);
  if (!stored) return [];
  try {
    const parsed = storageSchema.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : [];
  } catch (error) {
    if (error instanceof SyntaxError) return [];
    throw error;
  }
}

export default function OfferingDemoProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [applications, setApplications] =
    useState<DemoApplication[]>(loadApplications);
  const current = useRef(applications);
  const [now, setNow] = useState(() => Date.now());

  function save(next: DemoApplication[]) {
    sessionStorage.setItem(storageKey, JSON.stringify(next));
    current.current = next;
    setApplications(next);
    setNow(Date.now());
  }

  function submit(
    id: OfferingId,
    quantity: bigint,
    ack: Acknowledgement,
  ): ApplicationResult {
    if (current.current.some((record) => record.productId === id))
      return "duplicate";
    const at = Date.now();
    const items = listOfferings(at, current.current);
    const item = items.find((entry) => entry.id === id);
    if (!item || item.status !== "진행중") return "closed";
    if (quantity < item.minUnits || quantity > item.maxUnits) return "quantity";
    if (
      !ack.read ||
      ack.doc !== item.detail.prospectus.version ||
      !item.detail.riskChecks.every(([key]) => ack.risks.includes(key))
    )
      return "acknowledgement";
    const { availableCash } = readDemoAccount(
      readDemoOrders(),
      offeringBalances(items, current.current),
      readDemoPayouts(),
    );
    if (amountForUnits(quantity, item.unitPrice) > availableCash)
      return "insufficientCash";
    save([
      { productId: id, quantity: String(quantity), at, settled: false },
      ...current.current,
    ]);
    return "accepted";
  }

  return (
    <OfferingDemoContext.Provider
      value={{
        items: listOfferings(now, applications),
        applications,
        submit,
        settle: () =>
          save(current.current.map((record) => ({ ...record, settled: true }))),
        reset: () => save([]),
      }}
    >
      {children}
    </OfferingDemoContext.Provider>
  );
}
