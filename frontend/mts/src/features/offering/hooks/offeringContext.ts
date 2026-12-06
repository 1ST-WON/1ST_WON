import { createContext, useContext } from "react";
import type { DemoApplication, Offering, OfferingId } from "../mocks/offerings";
import { offeringLabel } from "../mocks/offerings";

export type Acknowledgement = { doc: string; read: true; risks: string[] };
export type ApplicationResult =
  | "accepted"
  | "duplicate"
  | "closed"
  | "quantity"
  | "acknowledgement"
  | "insufficientCash";

export type OfferingDemo = {
  items: Offering[];
  applications: DemoApplication[];
  submit: (
    id: OfferingId,
    quantity: bigint,
    ack: Acknowledgement,
  ) => ApplicationResult;
  settle: () => void;
  reset: () => void;
};

export const OfferingDemoContext = createContext<OfferingDemo | null>(null);

export function useOfferingDemo() {
  const demo = useContext(OfferingDemoContext);
  if (!demo) throw new Error("청약 데모를 초기화할 수 없어요.");
  return demo;
}

export function useCatalogOfferings() {
  return useOfferingDemo().items.map((item) => ({
    id: item.id,
    issuer: item.issuer,
    name: item.name,
    category: item.category,
    status: offeringLabel(item.status),
    subscribed: item.subscribedUnits,
    total: item.totalUnits,
  }));
}

export type CatalogOffering = ReturnType<typeof useCatalogOfferings>[number];
