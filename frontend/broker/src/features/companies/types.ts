import type { HistoryEntry } from "@/features/applications/types";

export const COMPANY_STATUSES = [
  "PENDING",
  "REVIEWING",
  "SUPPLEMENT",
  "APPROVED",
  "REJECTED",
] as const;
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export const COMPANY_STATUS_LABELS: Record<CompanyStatus, string> = {
  PENDING: "등록 대기",
  REVIEWING: "검토 중",
  SUPPLEMENT: "보완 요청",
  APPROVED: "승인 완료",
  REJECTED: "반려",
};

export function isCompanyStatus(value: unknown): value is CompanyStatus {
  return (
    typeof value === "string" &&
    (COMPANY_STATUSES as readonly string[]).includes(value)
  );
}

/** 심사 처리를 할 수 있는 상태 */
export const DECIDABLE_STATUSES: CompanyStatus[] = ["PENDING", "REVIEWING"];

export const EVIDENCE_DEFINITIONS = [
  {
    id: "biz-license",
    name: "사업자등록증",
    checkLabel: "사업자등록증 제출 여부",
    size: "1.2MB",
  },
  {
    id: "corp-registry",
    name: "법인등기부등본",
    checkLabel: "법인등기부등본 제출 여부",
    size: "3.8MB",
  },
  {
    id: "ceo-id",
    name: "대표자 신분증",
    checkLabel: "대표자 신분증 확인",
    size: "1.1MB",
  },
  {
    id: "company-intro",
    name: "회사소개서",
    checkLabel: "회사소개서 제출 여부",
    size: "5.6MB",
  },
  {
    id: "manager-proof",
    name: "담당자 재직증명서",
    checkLabel: "담당자 재직증명서 제출 여부",
    size: "0.9MB",
  },
] as const;

export const VERIFY_CHECKS = [
  { id: "biz-number", label: "사업자등록번호 일치 여부" },
  { id: "ceo-name", label: "대표자명 일치 여부" },
  { id: "address", label: "본사 주소 확인" },
  { id: "authority", label: "담당자 소속·제출 권한 확인" },
  { id: "public-info", label: "공개 가능 항목(IR/공시 활용) 검토" },
] as const;

export type VerifyCheckId = (typeof VERIFY_CHECKS)[number]["id"];

export function isVerifyCheckId(value: unknown): value is VerifyCheckId {
  return VERIFY_CHECKS.some((check) => check.id === value);
}

export interface CompanyEvidence {
  id: string;
  name: string;
  fileName: string;
  size: string;
  submittedAt: string;
}

export interface CompanyManager {
  name: string;
  position: string;
  phone: string;
  email: string;
}

export interface CompanyRegistration {
  id: string;
  name: string;
  ceo: string;
  businessNumber: string;
  industry: string;
  foundedOn: string;
  address: string;
  appliedAt: string;
  status: CompanyStatus;
  assignee?: string;
  manager: CompanyManager;
  intro: {
    /** 기업 소개 문단 */
    summary: string;
    mainBusiness: string;
    /** 주요 제품·서비스 */
    products: string[];
    /** 주요 고객·거래처 */
    customers: string;
    /** 핵심 경쟁력 */
    strengths: string[];
    revenue: string;
    headcount: string;
  };
  evidences: CompanyEvidence[];
  checks: Record<VerifyCheckId, boolean>;
  memo: string;
  history: HistoryEntry[];
}

export interface CompanyListQuery {
  name?: string;
  businessNumber?: string;
  manager?: string;
  status?: CompanyStatus;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export const MEMO_MAX = 500;

export type { ActionResult } from "@/features/applications/types";
