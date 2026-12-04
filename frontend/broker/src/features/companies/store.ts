import { kstDateKey } from "@/shared/lib/datetime";
import { createSeedCompanies } from "./seed";
import {
  COMPANY_STATUSES,
  DECIDABLE_STATUSES,
  EVIDENCE_DEFINITIONS,
  MEMO_MAX,
  VERIFY_CHECKS,
  type CompanyListQuery,
  type CompanyRegistration,
  type CompanyStatus,
  type VerifyCheckId,
} from "./types";

export class CompanyRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const globalStore = globalThis as typeof globalThis & {
  __companyStoreV6?: Map<string, CompanyRegistration>;
};

function store(): Map<string, CompanyRegistration> {
  if (!globalStore.__companyStoreV6) {
    globalStore.__companyStoreV6 = new Map(
      createSeedCompanies().map((company) => [company.id, company]),
    );
  }
  return globalStore.__companyStoreV6;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type CompanyFilter = Omit<CompanyListQuery, "status" | "page" | "size">;

function matchesFilter(company: CompanyRegistration, query: CompanyFilter) {
  if (!includes(company.name, query.name)) return false;
  if (!includes(company.businessNumber, query.businessNumber)) return false;
  if (!includes(company.manager.name, query.manager)) return false;
  const date = kstDateKey(company.appliedAt);
  return (!query.from || date >= query.from) && (!query.to || date <= query.to);
}

export function listCompanies(query: CompanyListQuery): {
  items: CompanyRegistration[];
  totalCount: number;
} {
  const filtered = [...store().values()]
    .filter((company) => matchesFilter(company, query))
    .filter((company) => !query.status || company.status === query.status)
    .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

/** 상태별 건수. 상태를 뺀 검색 조건(기업명·기간 등)은 그대로 적용한다. */
export function countCompaniesByStatus(
  query: CompanyFilter,
): Record<CompanyStatus | "ALL", number> {
  const counts = Object.fromEntries(
    [...COMPANY_STATUSES, "ALL"].map((key) => [key, 0]),
  ) as Record<CompanyStatus | "ALL", number>;
  for (const company of store().values()) {
    if (!matchesFilter(company, query)) continue;
    counts[company.status] += 1;
    counts.ALL += 1;
  }
  return counts;
}

export function getCompany(id: string): CompanyRegistration | undefined {
  return store().get(id);
}

/** 사업 등록 가능 여부. 승인된 기업만 사업을 등록할 수 있다. */
export function canRegisterProject(id: string): boolean {
  return store().get(id)?.status === "APPROVED";
}

export interface ChecklistRow {
  id: string;
  label: string;
  kind: "submit" | "verify";
  done: boolean;
}

/** 증빙 제출 여부(자동)와 담당자 확인 항목(수동)을 한 목록으로 돌려준다. */
export function checklistOf(company: CompanyRegistration): ChecklistRow[] {
  const submitted = new Set(company.evidences.map((evidence) => evidence.id));
  return [
    ...EVIDENCE_DEFINITIONS.map((item) => ({
      id: item.id,
      label: item.checkLabel,
      kind: "submit" as const,
      done: submitted.has(item.id),
    })),
    ...VERIFY_CHECKS.map((check) => ({
      id: check.id,
      label: check.label,
      kind: "verify" as const,
      done: company.checks[check.id],
    })),
  ];
}

function mustGet(id: string): CompanyRegistration {
  const company = store().get(id);
  if (!company)
    throw new CompanyRuleError("CMP-404", "기업 등록 신청을 찾을 수 없습니다.");
  return company;
}

function assertDecidable(company: CompanyRegistration, action: string) {
  if (!DECIDABLE_STATUSES.includes(company.status)) {
    throw new CompanyRuleError(
      "CMP-409",
      `현재 상태(${company.status === "SUPPLEMENT" ? "보완 요청" : "처리 완료"})에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

function record(
  company: CompanyRegistration,
  actor: string,
  action: string,
  note?: string,
) {
  company.history.push({ at: new Date().toISOString(), actor, action, note });
}

/** 검토 항목·메모를 처음 처리하면 검토 중으로 바꾸고 담당자를 지정한다. */
function startReview(company: CompanyRegistration, actor: string) {
  if (company.status !== "PENDING") return;
  company.status = "REVIEWING";
  company.assignee = actor;
  record(company, actor, "검토 시작");
}

export function setCheck(
  id: string,
  checkId: VerifyCheckId,
  done: boolean,
  actor: string,
) {
  const company = mustGet(id);
  assertDecidable(company, "검토 항목을 변경");
  if (company.checks[checkId] === done) return;
  startReview(company, actor);
  company.checks[checkId] = done;
  const label =
    VERIFY_CHECKS.find((check) => check.id === checkId)?.label ?? checkId;
  record(
    company,
    actor,
    done ? "검토 항목 확인" : "검토 항목 확인 취소",
    label,
  );
}

export function saveMemo(id: string, memo: string, actor: string) {
  const company = mustGet(id);
  assertDecidable(company, "검토 메모를 저장");
  const trimmed = memo.trim();
  if (trimmed.length > MEMO_MAX) {
    throw new CompanyRuleError(
      "CMP-001",
      `검토 메모는 ${MEMO_MAX}자 이내로 입력해 주세요.`,
    );
  }
  if (trimmed === company.memo) return;
  startReview(company, actor);
  company.memo = trimmed;
  record(company, actor, "검토 메모 저장");
}

export function requestSupplement(id: string, reason: string, actor: string) {
  const company = mustGet(id);
  assertDecidable(company, "보완 요청");
  startReview(company, actor);
  company.status = "SUPPLEMENT";
  record(company, actor, "보완 요청", reason);
}

export function approveCompany(id: string, actor: string) {
  const company = mustGet(id);
  assertDecidable(company, "승인");
  const unmet = checklistOf(company).filter((row) => !row.done);
  if (unmet.length > 0) {
    throw new CompanyRuleError(
      "CMP-422",
      `증빙 검토 체크리스트를 모두 완료해야 승인할 수 있습니다. 미완료: ${unmet.map((row) => row.label).join(", ")}`,
    );
  }
  company.status = "APPROVED";
  company.assignee ??= actor;
  record(company, actor, "승인");
}

export function rejectCompany(id: string, reason: string, actor: string) {
  const company = mustGet(id);
  assertDecidable(company, "반려");
  company.status = "REJECTED";
  company.assignee ??= actor;
  record(company, actor, "반려", reason);
}
