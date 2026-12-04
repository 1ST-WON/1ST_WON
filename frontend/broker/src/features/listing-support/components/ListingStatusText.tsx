import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { LISTING_STATUS_LABELS, type ListingStatus } from "../types";

const tones: Record<ListingStatus, StatusTone> = {
  NOT_TRADABLE: "neutral",
  TRADABLE: "done",
  RESTRICTED: "fail",
  CLOSED: "neutral",
};

/** 거래 상태 */
export function ListingStatusText({ status }: { status: ListingStatus }) {
  return (
    <StatusText tone={tones[status]}>
      {LISTING_STATUS_LABELS[status]}
    </StatusText>
  );
}
