import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import {
  ALLOC_STATUS_LABELS,
  SUBSCRIPTION_LABELS,
  type AllocStatus,
  type SubscriptionState,
} from "../types";

const allocTone: Record<AllocStatus, StatusTone> = {
  READY: "neutral",
  COMPUTED: "progress",
  DONE: "done",
};

const subscriptionTone: Record<SubscriptionState, StatusTone> = {
  DONE: "done",
  WAITING: "neutral",
};

export function AllocStatusText({ status }: { status: AllocStatus }) {
  return (
    <StatusText tone={allocTone[status]}>
      {ALLOC_STATUS_LABELS[status]}
    </StatusText>
  );
}

export function SubscriptionText({ state }: { state: SubscriptionState }) {
  return (
    <StatusText tone={subscriptionTone[state]}>
      {SUBSCRIPTION_LABELS[state]}
    </StatusText>
  );
}

/** 공모 성립은 초록, 모집 취소는 빨강 */
export function VerdictText({ ok, label }: { ok: boolean; label: string }) {
  return <StatusText tone={ok ? "done" : "fail"}>{label}</StatusText>;
}
