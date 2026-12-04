import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { COMPANY_STATUS_LABELS, type CompanyStatus } from "../types";

const tones: Record<CompanyStatus, StatusTone> = {
  PENDING: "neutral",
  REVIEWING: "progress",
  SUPPLEMENT: "caution",
  APPROVED: "done",
  REJECTED: "fail",
};

export function CompanyStatusBadge({
  status,
  size = "md",
}: {
  status: CompanyStatus;
  size?: "md" | "lg";
}) {
  return (
    <StatusText tone={tones[status]} size={size}>
      {COMPANY_STATUS_LABELS[status]}
    </StatusText>
  );
}
