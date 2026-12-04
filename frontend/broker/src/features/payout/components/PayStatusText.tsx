import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { PAY_STATUS_LABELS, type PayStatus } from "../types";

const tones: Record<PayStatus, StatusTone> = {
  READY: "neutral",
  PLANNED: "neutral",
  EXECUTING: "progress",
  PAID: "done",
};

/** 지급 상태 */
export function PayStatusText({ status }: { status: PayStatus }) {
  return (
    <StatusText tone={tones[status]}>{PAY_STATUS_LABELS[status]}</StatusText>
  );
}
