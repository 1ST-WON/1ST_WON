import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { REQUEST_STATUS_LABELS, type RequestStatus } from "../types";

const tones: Record<RequestStatus, StatusTone> = {
  WAITING: "neutral",
  RECEIVED: "done",
  CONTRACT: "done",
  REJECTED: "fail",
};

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return (
    <StatusText tone={tones[status]} size="lg">
      {REQUEST_STATUS_LABELS[status]}
    </StatusText>
  );
}
