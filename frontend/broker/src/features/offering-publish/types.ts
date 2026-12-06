import type { ContractType } from "@/features/contracts/types";
import type { PublicationPhase } from "@/features/offerings/types";

/**
 * 공개 관리 화면의 상태는 공개 준비와 공개 완료 둘뿐이다.
 * 청약 예정·진행·마감은 청약 현황 및 관리 화면에서 본다.
 */
export const STAGES = ["NOT_SCHEDULED", "SCHEDULED"] as const;
export type PublishStage = (typeof STAGES)[number];

export const STAGE_TAB_LABELS: Record<PublishStage, string> = {
  NOT_SCHEDULED: "공개 준비",
  SCHEDULED: "공개 완료",
};

export function isStage(value: unknown): value is PublishStage {
  return (
    typeof value === "string" && (STAGES as readonly string[]).includes(value)
  );
}

/** 공개 예약이 있으면 청약 시작 전·중·후 모두 공개 완료다. */
export function stageOf(phase: PublicationPhase): PublishStage {
  return phase === "NOT_SCHEDULED" ? "NOT_SCHEDULED" : "SCHEDULED";
}

export interface PublishQuery {
  productNo?: string;
  title?: string;
  company?: string;
  stage?: PublishStage;
  publish?: PublishStage;
  type?: ContractType;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export const SUMMARY_MAX = 2000;
export const RISK_NOTICE_MIN = 20;
export const RISK_NOTICE_MAX = 3000;

export type { ActionResult } from "@/features/applications/types";
