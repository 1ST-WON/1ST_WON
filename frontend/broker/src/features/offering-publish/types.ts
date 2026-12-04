import type { ContractType } from "@/features/contracts/types";
import type { PublicationPhase } from "@/features/offerings/types";

/** 탭은 공개 단계(PublicationPhase) 그대로 쓴다. */
export const STAGES: PublicationPhase[] = [
  "NOT_SCHEDULED",
  "SCHEDULED",
  "OPEN",
  "CLOSED",
];

export const STAGE_TAB_LABELS: Record<PublicationPhase, string> = {
  NOT_SCHEDULED: "공개 준비",
  SCHEDULED: "공개 완료",
  OPEN: "청약 진행",
  CLOSED: "청약 마감",
};

export function isStage(value: unknown): value is PublicationPhase {
  return (
    typeof value === "string" && (STAGES as readonly string[]).includes(value)
  );
}

/** 공개 상태: 공개 처리 여부와 MTS 노출 여부 */
export const PUBLISH_LABELS: Record<PublicationPhase, string> = {
  NOT_SCHEDULED: "공개 대기",
  SCHEDULED: "공개 완료",
  OPEN: "공개 중",
  CLOSED: "공개 종료",
};

/** 청약 상태. 공개 전에는 없다. */
export const SUBSCRIPTION_LABELS: Record<PublicationPhase, string | null> = {
  NOT_SCHEDULED: null,
  SCHEDULED: "청약 예정",
  OPEN: "청약 진행",
  CLOSED: "청약 마감",
};

export interface PublishQuery {
  productNo?: string;
  title?: string;
  company?: string;
  stage?: PublicationPhase;
  publish?: PublicationPhase;
  subscription?: PublicationPhase;
  type?: ContractType;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export interface Requirement {
  id: string;
  label: string;
  done: boolean;
  detail: string;
}

export const SUMMARY_MAX = 2000;
export const RISK_NOTICE_MIN = 20;
export const RISK_NOTICE_MAX = 3000;
export const FINDINGS_MAX = 1000;

export type { ActionResult } from "@/features/applications/types";
