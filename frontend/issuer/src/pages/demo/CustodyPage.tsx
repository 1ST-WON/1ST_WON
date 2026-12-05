import { CustodyView } from "@/features/demo/components/CustodyView";
import { LIVE_INFO, PILOT } from "@/features/demo/pilotData";
import { DEMO_LIVE } from "@/features/home/demoData";

export default function CustodyPage({ kind }: { kind: "live" | "pilot" }) {
  return kind === "live" ? (
    <CustodyView
      name={DEMO_LIVE.name}
      book={LIVE_INFO.bookQuantity}
      ledger={LIVE_INFO.bookQuantity}
      total={LIVE_INFO.totalText}
      checkedAt={LIVE_INFO.asOfFull}
    />
  ) : (
    <CustodyView
      name={PILOT.name}
      book="0"
      ledger="0"
      total={LIVE_INFO.totalText}
      checkedAt={PILOT.endedAt}
    />
  );
}
