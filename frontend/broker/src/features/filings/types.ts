/** 화면의 탭 단계. 증권신고서 상태와 공개 단계에서 계산한다. */
/** 시연용 고정값. 신고서 종류를 따로 구분하지 않는다. */
export const FILING_TYPE_LABEL = "모의 증권신고서";

/** 첨부 문서 3종의 합계 한도 */
export const ATTACHMENT_TOTAL_MAX_BYTES = 10 * 1024 * 1024;

export const STAGES = ["WRITING", "EFFECTIVE", "EXPIRED"] as const;
export type FilingStage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<FilingStage, string> = {
  WRITING: "제출 전",
  EFFECTIVE: "효력 발생",
  EXPIRED: "효력 종료",
};

export function isStage(value: unknown): value is FilingStage {
  return (
    typeof value === "string" && (STAGES as readonly string[]).includes(value)
  );
}

export interface FilingQuery {
  productNo?: string;
  title?: string;
  company?: string;
  stage?: FilingStage;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export type { ActionResult } from "@/features/applications/types";
