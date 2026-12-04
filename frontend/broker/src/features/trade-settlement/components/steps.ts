import type { Settlement, SettlementStatus } from "../types";
import type { Step } from "./ui";

const LABELS = [
  "체결 수신",
  "결제 준비",
  "권리이전",
  "온체인 확정",
  "결제 완료",
];

/** 지금 해야 할 단계의 위치(0부터). 5이면 모두 끝난 것이다. */
const CURRENT: Record<Exclude<SettlementStatus, "ON_HOLD">, number> = {
  PENDING: 1,
  READY: 2,
  TRANSFERRING: 3,
  FINALIZED: 4,
  SETTLED: 5,
};

export function stepsFor(settlement: Settlement): Step[] {
  const held = settlement.status === "ON_HOLD";
  const base = held
    ? (settlement.hold?.fromStatus ?? "READY")
    : settlement.status;
  const current = CURRENT[base === "ON_HOLD" ? "READY" : base];
  return LABELS.map((label, index): Step => {
    if (index < current) return { label, state: "done" };
    if (index === current) return { label, state: held ? "hold" : "current" };
    return { label, state: "todo" };
  });
}
