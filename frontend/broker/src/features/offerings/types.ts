import type { UploadedFileInfo } from "@/shared/lib/upload";

export type ActionResult = { ok: true } | { ok: false; message: string };

// SEC-015 증권신고서. 금융위 연동은 모의 처리한다.
export type FilingStatus =
  "DRAFT" | "SUBMITTED" | "CORRECTION_REQUESTED" | "ACCEPTED" | "EFFECTIVE";

export const FILING_STATUS_LABELS: Record<FilingStatus, string> = {
  DRAFT: "작성 중",
  SUBMITTED: "제출 · 심사 중",
  CORRECTION_REQUESTED: "정정 요구",
  ACCEPTED: "수리",
  EFFECTIVE: "효력 발생",
};

export interface FilingEvent {
  at: string;
  status: FilingStatus;
  actor: string;
  note?: string;
}

export interface SecuritiesFiling {
  status: FilingStatus;
  document?: UploadedFileInfo;
  /** 신고 때 함께 낸 IP 가치평가서(선택). 증권사 직원만 본다. */
  ipValuationDocument?: UploadedFileInfo;
  memo: string;
  receiptNo?: string;
  submittedAt?: string;
  acceptedAt?: string;
  effectiveAt?: string;
  correctionReason?: string;
  events: FilingEvent[];
}

// SEC-016 투자설명서
export interface Prospectus {
  /** 설명서 버전. 다시 등록할 때마다 1씩 오른다. 투자자는 청약 전에 현재 버전을 확인해야 한다. */
  version: number;
  summary: string;
  riskNotice: string;
  /** 등록 시점의 최소 성립 조건 고지문. 발행 조건이 바뀌면 다시 등록해야 한다. */
  minimumConditions: string[];
  document?: UploadedFileInfo;
  registeredBy: string;
  registeredAt: string;
}

// SEC-017 공개 조건 중 '실사 기록'
export const DUE_DILIGENCE_METHODS = ["ON_SITE", "DOCUMENT", "VIDEO"] as const;
export type DueDiligenceMethod = (typeof DUE_DILIGENCE_METHODS)[number];
export const DUE_DILIGENCE_METHOD_LABELS: Record<DueDiligenceMethod, string> = {
  ON_SITE: "현장 실사",
  DOCUMENT: "서면 실사",
  VIDEO: "화상 실사",
};

export type DueDiligenceResult = "NO_ISSUE" | "ISSUE_FOUND";
export const DUE_DILIGENCE_RESULT_LABELS: Record<DueDiligenceResult, string> = {
  NO_ISSUE: "이상 없음",
  ISSUE_FOUND: "문제 발견",
};

export interface DueDiligenceRecord {
  conductedOn: string;
  method: DueDiligenceMethod;
  findings: string;
  result: DueDiligenceResult;
  recordedBy: string;
  recordedAt: string;
}

// SEC-017 상품 공개
export interface Publication {
  openAt: string;
  closeAt: string;
  scheduledBy: string;
  scheduledAt: string;
}

/** 공개 단계는 저장하지 않고 현재 시각으로 계산한다. */
export type PublicationPhase =
  "NOT_SCHEDULED" | "SCHEDULED" | "OPEN" | "CLOSED";

export const PUBLICATION_PHASE_LABELS: Record<PublicationPhase, string> = {
  NOT_SCHEDULED: "미공개",
  SCHEDULED: "공개 예약",
  OPEN: "청약 진행 중",
  CLOSED: "청약 기간 종료",
};

export interface OfferingRecord {
  applicationId: string;
  /** 공개 요청이 보낸 version과 맞는지 확인하는 값. 신고·투자설명서가 바뀔 때마다 오른다. */
  version: number;
  filing: SecuritiesFiling;
  prospectus?: Prospectus;
  dueDiligence?: DueDiligenceRecord;
  publication?: Publication;
}

export type PublicationConditionKey = "filing" | "prospectus";

export interface PublicationCondition {
  key: PublicationConditionKey;
  label: string;
  met: boolean;
  detail: string;
}
