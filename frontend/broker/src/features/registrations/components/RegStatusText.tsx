import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { REG_STATUS_LABELS, type RegStatus } from "../types";

const tones: Record<RegStatus, StatusTone> = {
  REQUESTED: "neutral",
  PROCESSING: "progress",
  APPROVED: "done",
  FAILED: "fail",
};

/** 등록 상태 */
export function RegStatusText({ status }: { status: RegStatus }) {
  return (
    <StatusText tone={tones[status]}>{REG_STATUS_LABELS[status]}</StatusText>
  );
}
