import type { HistoryEntry } from "@/features/applications/types";

/**
 * 투자계약 상태. API 명세 v9의 DRAFT → OFFERED → CONCLUDED와 같은 값을 쓴다.
 * CHANGING(변경 관리)은 명세에 없는 예외 상태다(체결된 계약의 변경 요청). 팀 확인 전까지 화면에서만 쓴다.
 */
export const CONTRACT_STATUSES = [
  "DRAFT",
  "OFFERED",
  "CONCLUDED",
  "CHANGING",
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  DRAFT: "계약 작성 중",
  OFFERED: "기업 검토 중",
  CONCLUDED: "계약 체결 완료",
  CHANGING: "변경 관리",
};

export const NEXT_TASK_LABELS: Record<ContractStatus, string> = {
  DRAFT: "계약서 작성",
  OFFERED: "기업 검토 확인",
  CONCLUDED: "청약 공고 등록",
  CHANGING: "계약 변경 검토",
};

export function isContractStatus(value: unknown): value is ContractStatus {
  return (
    typeof value === "string" &&
    (CONTRACT_STATUSES as readonly string[]).includes(value)
  );
}

export const INVESTMENT_CONTRACT_SECURITY = "투자계약증권";

export const CONTRACT_TYPES = [
  INVESTMENT_CONTRACT_SECURITY,
  "수익증권(공동사업)",
] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];

export function isContractType(value: unknown): value is ContractType {
  return (
    typeof value === "string" &&
    (CONTRACT_TYPES as readonly string[]).includes(value)
  );
}

/** 체결 전까지만 계약서를 고칠 수 있다. */
export const EDITABLE_STATUSES: ContractStatus[] = [
  "DRAFT",
  "OFFERED",
  "CHANGING",
];

export const CONTRACT_NO_PREFIX = "CTR-2026-";

/**
 * 발행인의 모의 동의. 동의는 대상 계약 버전에만 적용되며, 계약서가 수정되어 버전이 바뀌면 효력을 잃는다.
 */
export interface ContractConsent {
  /** 동의한 발행인 담당자 */
  by: string;
  at: string;
  /** 동의 대상 계약 버전 */
  version: number;
}

export interface Contract {
  id: string;
  applicationId: string;
  /** 계약 단계로 이동한 발행 신청 */
  requestId: string;
  type: ContractType;
  status: ContractStatus;
  /** 계약서 작성일 */
  draftedAt: string;
  companySharePercent: number;
  purpose: string;
  rights: string;
  memo: string;
  /** 계약서 버전. 수정할 때마다 1씩 오른다. */
  version: number;
  /** 현재 버전에 대한 발행인 동의. 없거나 버전이 다르면 체결할 수 없다. */
  consent?: ContractConsent;
  history: HistoryEntry[];
}

export interface ContractQuery {
  title?: string;
  company?: string;
  status?: ContractStatus;
  type?: ContractType;
  from?: string;
  to?: string;
}

export const MEMO_MAX = 500;
export const PURPOSE_MAX = 200;

/** 이력 화면에서 "변경 이력"으로 따로 모아 보는 처리 */
export const CHANGE_ACTIONS = ["계약서 수정", "계약 변경 요청"];

/** 현재 계약 버전에 대한 동의가 있는지 */
export function hasValidConsent(contract: {
  version: number;
  consent?: ContractConsent;
}): boolean {
  return contract.consent?.version === contract.version;
}

export type { ActionResult } from "@/features/applications/types";
