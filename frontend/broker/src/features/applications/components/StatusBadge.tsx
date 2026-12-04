import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { STATUS_LABELS, type ApplicationStatus } from "../types";

const tones: Record<ApplicationStatus, StatusTone> = {
  RECEIVED: "neutral",
  REVIEW: "progress",
  SUPPLEMENT: "caution",
  PENDING_APPROVAL: "neutral",
  APPROVED: "done",
  REJECTED: "fail",
};

export function StatusBadge({
  status,
  size = "md",
}: {
  status: ApplicationStatus;
  size?: "md" | "lg";
}) {
  return (
    <StatusText tone={tones[status]} size={size}>
      {STATUS_LABELS[status]}
    </StatusText>
  );
}
