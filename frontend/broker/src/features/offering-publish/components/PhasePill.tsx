import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { STAGE_TAB_LABELS, type PublishStage } from "../types";

const publishTone: Record<PublishStage, StatusTone> = {
  NOT_SCHEDULED: "neutral",
  SCHEDULED: "done",
};

/** 공개 상태: 공개 준비·공개 완료 */
export function PublishPill({ stage }: { stage: PublishStage }) {
  return (
    <StatusText tone={publishTone[stage]}>{STAGE_TAB_LABELS[stage]}</StatusText>
  );
}
