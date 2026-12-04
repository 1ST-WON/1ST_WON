import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { TERM_STATUS_LABELS, type TermStatus } from "../types";

const tones: Record<TermStatus, StatusTone> = {
  REVIEWING: "progress",
  PENDING: "neutral",
  CONFIRMED: "done",
};

/** 표 안(plain)은 작게, 상세 화면은 크게 보여 준다. */
export function TermsStatusBadge({
  status,
  plain = false,
}: {
  status: TermStatus;
  plain?: boolean;
}) {
  return (
    <StatusText tone={tones[status]} size={plain ? "md" : "lg"}>
      {TERM_STATUS_LABELS[status]}
    </StatusText>
  );
}
