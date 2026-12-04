import type { PublicationPhase } from "@/features/offerings/types";
import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { PUBLISH_LABELS, SUBSCRIPTION_LABELS } from "../types";

const publishTone: Record<PublicationPhase, StatusTone> = {
  NOT_SCHEDULED: "neutral",
  SCHEDULED: "done",
  OPEN: "progress",
  CLOSED: "neutral",
};

const subscriptionTone: Record<PublicationPhase, StatusTone> = {
  NOT_SCHEDULED: "neutral",
  SCHEDULED: "neutral",
  OPEN: "progress",
  CLOSED: "neutral",
};

/** 공개 상태: 공개 대기·공개 완료·공개 중·공개 종료 */
export function PublishPill({ phase }: { phase: PublicationPhase }) {
  return (
    <StatusText tone={publishTone[phase]}>{PUBLISH_LABELS[phase]}</StatusText>
  );
}

/** 청약 상태: 공개 전에는 "-" */
export function SubscriptionPill({ phase }: { phase: PublicationPhase }) {
  const label = SUBSCRIPTION_LABELS[phase];
  return label ? (
    <StatusText tone={subscriptionTone[phase]}>{label}</StatusText>
  ) : (
    <span className="text-muted">-</span>
  );
}
