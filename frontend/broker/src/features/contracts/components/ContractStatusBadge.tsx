import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { CONTRACT_STATUS_LABELS, type ContractStatus } from "../types";

const tones: Record<ContractStatus, StatusTone> = {
  DRAFT: "neutral",
  OFFERED: "progress",
  CONCLUDED: "done",
  CHANGING: "caution",
};

/** 표 안(plain)은 작게, 상세 화면은 크게 보여 준다. */
export function ContractStatusBadge({
  status,
  plain = false,
}: {
  status: ContractStatus;
  plain?: boolean;
}) {
  return (
    <StatusText tone={tones[status]} size={plain ? "md" : "lg"}>
      {CONTRACT_STATUS_LABELS[status]}
    </StatusText>
  );
}
