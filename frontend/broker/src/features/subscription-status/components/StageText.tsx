import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { STAGE_LABELS, type SubscriptionStage } from "../types";

const tones: Record<SubscriptionStage, StatusTone> = {
  SCHEDULED: "neutral",
  OPEN: "progress",
  CLOSED: "neutral",
};

/** 청약 상태 */
export function StageText({
  stage,
  label,
}: {
  stage: SubscriptionStage;
  label?: string;
}) {
  return (
    <StatusText tone={tones[stage]}>{label ?? STAGE_LABELS[stage]}</StatusText>
  );
}
