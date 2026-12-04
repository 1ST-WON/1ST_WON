import type { ContractType } from "@/features/contracts/types";

/** 화면의 탭 단계. 증권신고서 상태와 공개 단계에서 계산한다. */
export const STAGES = [
  "WRITING",
  "SUBMITTED",
  "REVIEWING",
  "EFFECTIVE",
  "EXPIRED",
] as const;
export type FilingStage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<FilingStage, string> = {
  WRITING: "작성 중",
  SUBMITTED: "제출 완료",
  REVIEWING: "심사 중",
  EFFECTIVE: "효력 발생",
  EXPIRED: "효력 종료",
};

export function isStage(value: unknown): value is FilingStage {
  return (
    typeof value === "string" && (STAGES as readonly string[]).includes(value)
  );
}

export type NextStep = "submit" | "start" | "accept" | "effect";

export interface FilingQuery {
  productNo?: string;
  title?: string;
  company?: string;
  stage?: FilingStage;
  type?: ContractType;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export const MEMO_MAX = 500;
export const REASON_MAX = 500;

export type { ActionResult } from "@/features/applications/types";
