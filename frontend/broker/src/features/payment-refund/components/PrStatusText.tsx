import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { PR_STATUS_LABELS, type PrStatus } from "../types";

const tones: Record<PrStatus, StatusTone> = {
  PROCESSING: "progress",
  REFUNDED: "done",
  PAID: "done",
};

/** 처리 상태 */
export function PrStatusText({ status }: { status: PrStatus }) {
  return (
    <StatusText tone={tones[status]}>{PR_STATUS_LABELS[status]}</StatusText>
  );
}
