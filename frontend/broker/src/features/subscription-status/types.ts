import type { PublicationPhase } from "@/features/offerings/types";

/** 청약 대상은 공개 예약된 상품이라 공개 전(NOT_SCHEDULED) 단계는 없다. */
export type SubscriptionStage = Exclude<PublicationPhase, "NOT_SCHEDULED">;

export const STAGES: SubscriptionStage[] = ["SCHEDULED", "OPEN", "CLOSED"];

export const STAGE_LABELS: Record<SubscriptionStage, string> = {
  SCHEDULED: "청약 예정",
  OPEN: "청약 진행",
  CLOSED: "청약 마감",
};

export function isStage(value: unknown): value is SubscriptionStage {
  return (
    typeof value === "string" && (STAGES as readonly string[]).includes(value)
  );
}

export interface StatusQuery {
  productNo?: string;
  title?: string;
  company?: string;
  stage?: SubscriptionStage;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export type { ActionResult } from "@/features/applications/types";
