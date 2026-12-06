import { PATENT_COMMERCIALIZATION_CATEGORY } from "@/features/applications/stage";
import { getApplication } from "@/features/applications/store";
import { STATUS_LABELS, type Application } from "@/features/applications/types";
import { kstDateKey } from "@/shared/lib/datetime";
import {
  MEMO_MAX,
  OPEN_REQUEST_STATUSES,
  REQUEST_TABS,
  REQUIRED_DOCUMENTS,
  tabOf,
  type IssuanceRequest,
  type RequestCheck,
  type RequestDocument,
  type RequestQuery,
  type RequestStatus,
  type RequestTab,
} from "./types";

export class RequestRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const REVIEWER = "김우리";

const REASON_BY_CATEGORY: Record<string, string> = {
  [PATENT_COMMERCIALIZATION_CATEGORY]:
    "등록 특허 기반 제품의 양산 및 시장 검증 자금 조달",
  "신제품 양산": "신제품 양산 설비 확충 및 시장 검증 자금 조달",
  "콘텐츠 제작": "콘텐츠 제작비 및 마케팅 자금 조달",
};

function buildDocuments(
  application: Application,
  submittedAt: string,
  missing: string[] = [],
): RequestDocument[] {
  return REQUIRED_DOCUMENTS.filter((doc) => !missing.includes(doc.id)).map(
    (doc) => ({
      id: doc.id,
      name: doc.name,
      fileName: `${doc.name.replaceAll(" ", "")}_${application.company.name}.pdf`,
      size: doc.size,
      submittedAt,
    }),
  );
}

interface SeedInput {
  seq: number;
  /** 연결할 사업 심사 신청 번호(끝 4자리) */
  appSeq: number;
  status: RequestStatus;
  submittedAt: string;
  offerFrom: string;
  offerTo: string;
  missingDocuments?: string[];
  assignee?: string;
  receivedAt?: string;
  contractAt?: string;
  rejected?: { at: string; reason: string };
  memo?: string;
}

function buildRequest(input: SeedInput): IssuanceRequest | null {
  const application = getApplication(
    `APP-2611-${String(input.appSeq).padStart(4, "0")}`,
  );
  if (!application) return null;

  const history: IssuanceRequest["history"] = [
    {
      at: input.submittedAt,
      actor: application.company.name,
      action: "발행 신청 제출",
    },
  ];
  if (input.receivedAt) {
    history.push({
      at: input.receivedAt,
      actor: REVIEWER,
      action: "접수 승인",
    });
  }
  if (input.contractAt) {
    history.push({
      at: input.contractAt,
      actor: REVIEWER,
      action: "계약 관리 연결",
      note: "투자계약 관리 단계로 이동",
    });
  }
  if (input.rejected) {
    history.push({
      at: input.rejected.at,
      actor: REVIEWER,
      action: "반려",
      note: input.rejected.reason,
    });
  }

  return {
    id: `IS-2611-${String(input.seq).padStart(4, "0")}`,
    applicationId: application.id,
    status: input.status,
    submittedAt: input.submittedAt,
    assignee: input.assignee,
    desiredAmountWon: application.offer.targetAmountWon,
    unitPriceWon: application.offer.unitPriceWon,
    minSuccessRatePercent: application.offer.minSuccessRatePercent,
    offerFrom: input.offerFrom,
    offerTo: input.offerTo,
    reason:
      REASON_BY_CATEGORY[application.project.category] ?? "사업 자금 조달",
    documents: buildDocuments(
      application,
      input.submittedAt,
      input.missingDocuments,
    ),
    memo: input.memo ?? "",
    history,
  };
}

function createSeedRequests(): IssuanceRequest[] {
  const seeds: SeedInput[] = [
    {
      seq: 7,
      appSeq: 1,
      status: "CONTRACT",
      submittedAt: "2026-11-08T01:30:00Z",
      offerFrom: "2026-12-01",
      offerTo: "2026-12-08",
      assignee: REVIEWER,
      receivedAt: "2026-11-08T05:00:00Z",
      contractAt: "2026-11-09T02:00:00Z",
      memo: "접수 승인 후 투자계약관리 단계에서 계약 조건 검토 예정",
    },
    {
      seq: 8,
      appSeq: 3,
      status: "CONTRACT",
      submittedAt: "2026-11-12T02:10:00Z",
      offerFrom: "2026-12-03",
      offerTo: "2026-12-10",
      assignee: REVIEWER,
      receivedAt: "2026-11-12T07:00:00Z",
      contractAt: "2026-11-13T03:00:00Z",
    },
    {
      seq: 9,
      appSeq: 17,
      status: "REJECTED",
      submittedAt: "2026-11-15T04:00:00Z",
      offerFrom: "2026-12-05",
      offerTo: "2026-12-12",
      assignee: REVIEWER,
      rejected: {
        at: "2026-11-16T06:10:00Z",
        reason:
          "공모 희망 기간이 심사 승인 조건과 맞지 않아 기간을 조정해 다시 신청해 주세요.",
      },
    },
    {
      seq: 10,
      appSeq: 16,
      status: "CONTRACT",
      submittedAt: "2026-11-12T03:20:00Z",
      offerFrom: "2026-12-08",
      offerTo: "2026-12-15",
      assignee: REVIEWER,
      receivedAt: "2026-11-13T01:45:00Z",
      contractAt: "2026-11-14T05:00:00Z",
    },
    {
      seq: 11,
      appSeq: 15,
      status: "WAITING",
      submittedAt: "2026-11-19T05:30:00Z",
      offerFrom: "2026-12-10",
      offerTo: "2026-12-17",
      missingDocuments: ["account-support"],
    },
    {
      seq: 12,
      appSeq: 14,
      status: "CONTRACT",
      submittedAt: "2026-11-22T02:15:00Z",
      offerFrom: "2026-12-09",
      offerTo: "2026-12-16",
      assignee: REVIEWER,
      receivedAt: "2026-11-23T01:30:00Z",
      contractAt: "2026-11-24T02:00:00Z",
    },
    {
      seq: 13,
      appSeq: 17,
      status: "RECEIVED",
      submittedAt: "2026-11-24T04:45:00Z",
      offerFrom: "2026-12-12",
      offerTo: "2026-12-19",
      assignee: REVIEWER,
      receivedAt: "2026-11-25T02:00:00Z",
    },
    {
      seq: 14,
      appSeq: 18,
      status: "CONTRACT",
      submittedAt: "2026-11-16T09:00:00Z",
      offerFrom: "2026-12-11",
      offerTo: "2026-12-18",
      assignee: REVIEWER,
      receivedAt: "2026-11-17T01:00:00Z",
      contractAt: "2026-11-17T03:00:00Z",
    },
    {
      seq: 15,
      appSeq: 20,
      status: "RECEIVED",
      submittedAt: "2026-11-28T01:00:00Z",
      offerFrom: "2026-11-27",
      offerTo: "2026-12-03",
      assignee: REVIEWER,
      receivedAt: "2026-11-28T05:00:00Z",
    },
  ];
  return seeds
    .map(buildRequest)
    .filter((request): request is IssuanceRequest => request !== null);
}

const globalStore = globalThis as typeof globalThis & {
  __issuanceRequestStoreV3?: Map<string, IssuanceRequest>;
};

function store(): Map<string, IssuanceRequest> {
  if (!globalStore.__issuanceRequestStoreV3) {
    globalStore.__issuanceRequestStoreV3 = new Map(
      createSeedRequests().map((request) => [request.id, request]),
    );
  }
  return globalStore.__issuanceRequestStoreV3;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type RequestFilter = Omit<RequestQuery, "status" | "page" | "size">;

function matches(request: IssuanceRequest, filter: RequestFilter) {
  const application = getApplication(request.applicationId);
  if (!includes(application?.project.title ?? "", filter.title)) return false;
  if (!includes(application?.company.name ?? "", filter.company)) return false;
  if (!includes(request.id, filter.requestNo)) return false;
  const date = kstDateKey(request.submittedAt);
  return (
    (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to)
  );
}

export interface RequestRow {
  request: IssuanceRequest;
  application: Application;
}

function toRow(request: IssuanceRequest): RequestRow | null {
  const application = getApplication(request.applicationId);
  return application ? { request, application } : null;
}

export function searchRequests(query: RequestQuery): {
  items: RequestRow[];
  totalCount: number;
} {
  const filtered = [...store().values()]
    .filter((request) => matches(request, query))
    .filter(
      (request) => !query.status || tabOf(request.status) === query.status,
    )
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .map(toRow)
    .filter((row): row is RequestRow => row !== null);
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countRequestsByStatus(
  filter: RequestFilter,
): Record<RequestTab | "ALL", number> {
  const counts = Object.fromEntries(
    [...REQUEST_TABS, "ALL"].map((key) => [key, 0]),
  ) as Record<RequestTab | "ALL", number>;
  for (const request of store().values()) {
    if (!matches(request, filter)) continue;
    counts[tabOf(request.status)] += 1;
    counts.ALL += 1;
  }
  return counts;
}

export function getRequestRow(id: string): RequestRow | null {
  const request = store().get(id);
  return request ? toRow(request) : null;
}

/** 이미 진행 중인(반려되지 않은) 발행 신청 */
function activeRequestFor(
  applicationId: string,
  exceptId?: string,
): IssuanceRequest | undefined {
  return [...store().values()].find(
    (request) =>
      request.applicationId === applicationId &&
      request.id !== exceptId &&
      request.status !== "REJECTED",
  );
}

/** 사업 심사 승인일. 처리 이력에서 마지막 승인 기록을 찾는다. */
export function approvalDateOf(application: Application): string | undefined {
  return [...application.history]
    .reverse()
    .find((entry) => entry.action === "승인")?.at;
}

/** 접수 검토 항목. 사업 심사 결과와 제출 내용에서 자동으로 판정한다. */
export function checksOf(
  request: IssuanceRequest,
  application: Application,
): RequestCheck[] {
  const approved = application.status === "APPROVED";
  const requiredFilled =
    BigInt(request.desiredAmountWon) > BigInt(0) &&
    BigInt(request.unitPriceWon) > BigInt(0) &&
    request.offerFrom !== "" &&
    request.offerTo !== "" &&
    request.reason.trim() !== "";
  const documentsOk = request.documents.length === REQUIRED_DOCUMENTS.length;
  const duplicate = activeRequestFor(request.applicationId, request.id);
  const base = [
    {
      id: "review-approved",
      label: "사업 심사 승인 확인",
      ok: approved,
      detail: `사업 심사 상태: ${STATUS_LABELS[application.status]}`,
    },
    {
      id: "required-fields",
      label: "필수 항목 확인",
      ok: requiredFilled,
      detail: requiredFilled
        ? "희망 모집금액·1좌 금액·공모 기간·신청 사유 입력됨"
        : "필수 입력 항목이 비어 있습니다.",
    },
    {
      id: "document-version",
      label: "제출 버전 확인",
      ok: documentsOk,
      detail: `${request.documents.length} / ${REQUIRED_DOCUMENTS.length}건 제출`,
    },
    {
      id: "duplicate",
      label: "중복 신청 확인",
      ok: !duplicate,
      detail: duplicate
        ? `진행 중인 신청이 있습니다 (${duplicate.id})`
        : "동일 사업의 진행 중인 신청 없음",
    },
  ];
  const linkable = base.every((check) => check.ok);
  return [
    ...base,
    {
      id: "contract-link",
      label: "계약 연계 가능 여부",
      ok: linkable,
      detail: linkable
        ? "계약 단계로 연결할 수 있습니다."
        : "위 항목을 모두 충족해야 연결할 수 있습니다.",
    },
  ];
}

function mustGet(id: string): IssuanceRequest {
  const request = store().get(id);
  if (!request)
    throw new RequestRuleError("ISR-404", "발행 신청을 찾을 수 없습니다.");
  return request;
}

function assertStatus(
  request: IssuanceRequest,
  allowed: RequestStatus[],
  action: string,
) {
  if (!allowed.includes(request.status)) {
    throw new RequestRuleError(
      "ISR-409",
      `현재 상태에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

function record(
  request: IssuanceRequest,
  actor: string,
  action: string,
  note?: string,
) {
  request.history.push({ at: new Date().toISOString(), actor, action, note });
}

export function receiveRequest(id: string, actor: string) {
  const request = mustGet(id);
  assertStatus(request, ["WAITING"], "접수 승인");
  const application = getApplication(request.applicationId);
  if (!application)
    throw new RequestRuleError(
      "ISR-404",
      "연결된 사업 심사 신청을 찾을 수 없습니다.",
    );
  // 계약 연계 가능 여부는 나머지 항목의 결과이므로 앞의 네 항목만 따로 본다.
  const unmet = checksOf(request, application)
    .slice(0, 4)
    .filter((check) => !check.ok);
  if (unmet.length > 0) {
    throw new RequestRuleError(
      "ISR-422",
      `접수 검토 항목을 모두 충족해야 승인할 수 있습니다. 미충족: ${unmet.map((check) => check.label).join(", ")}`,
    );
  }
  request.status = "RECEIVED";
  request.assignee = actor;
  record(request, actor, "접수 승인");
}

export function linkContract(id: string, actor: string) {
  const request = mustGet(id);
  assertStatus(request, ["RECEIVED"], "계약 관리에 연결");
  request.status = "CONTRACT";
  record(request, actor, "계약 관리 연결", "투자계약 관리 단계로 이동");
}

export function rejectRequest(id: string, reason: string, actor: string) {
  const request = mustGet(id);
  assertStatus(request, OPEN_REQUEST_STATUSES, "반려");
  request.status = "REJECTED";
  request.assignee ??= actor;
  record(request, actor, "반려", reason);
}

export function saveMemo(id: string, memo: string, actor: string) {
  const request = mustGet(id);
  assertStatus(request, OPEN_REQUEST_STATUSES, "담당자 메모를 저장");
  const trimmed = memo.trim();
  if (trimmed.length > MEMO_MAX) {
    throw new RequestRuleError(
      "ISR-001",
      `담당자 메모는 ${MEMO_MAX}자 이내로 입력해 주세요.`,
    );
  }
  if (trimmed === request.memo) return;
  request.memo = trimmed;
  record(request, actor, "담당자 메모 저장");
}

/**
 * 기업 웹의 발행 신청 제출 수신. 사업 심사가 승인된 사업만 신청할 수 있고, 사업당 진행 중인 신청은 1건뿐이다.
 * 같은 신청을 반복해도 새 건을 만들지 않고 이미 접수된 건을 돌려준다.
 */
export function submitRequest(
  applicationId: string,
  reason: string,
): { request: IssuanceRequest; replayed: boolean } {
  const existing = activeRequestFor(applicationId);
  if (existing) return { request: existing, replayed: true };
  return { request: createRequest(applicationId, reason), replayed: false };
}

function createRequest(applicationId: string, reason: string): IssuanceRequest {
  const application = getApplication(applicationId);
  if (!application)
    throw new RequestRuleError("ISR-404", "사업 심사 신청을 찾을 수 없습니다.");
  if (application.status !== "APPROVED") {
    throw new RequestRuleError(
      "ISR-403",
      "사업 심사가 승인된 사업만 발행을 신청할 수 있습니다.",
    );
  }
  const now = new Date();
  const nextSeq =
    Math.max(
      0,
      ...[...store().keys()].map(
        (key) => Number.parseInt(key.slice(-4), 10) || 0,
      ),
    ) + 1;
  const day = (offset: number) =>
    kstDateKey(new Date(now.getTime() + offset * 86_400_000).toISOString());
  const submittedAt = now.toISOString();

  const request: IssuanceRequest = {
    id: `IS-2611-${String(nextSeq).padStart(4, "0")}`,
    applicationId,
    status: "WAITING",
    submittedAt,
    desiredAmountWon: application.offer.targetAmountWon,
    unitPriceWon: application.offer.unitPriceWon,
    minSuccessRatePercent: application.offer.minSuccessRatePercent,
    offerFrom: day(14),
    offerTo: day(21),
    reason:
      reason.trim() ||
      REASON_BY_CATEGORY[application.project.category] ||
      "사업 자금 조달",
    documents: buildDocuments(application, submittedAt),
    memo: "",
    history: [
      {
        at: submittedAt,
        actor: application.company.name,
        action: "발행 신청 제출",
      },
    ],
  };
  store().set(request.id, request);
  return request;
}

/** 발행 신청 번호로 조회한다. 투자계약 관리에서 연결된 신청을 찾을 때 쓴다. */
export function getRequest(id: string): IssuanceRequest | undefined {
  return store().get(id);
}

/** 계약 단계로 이동한 발행 신청 전체 */
export function listContractRequests(): IssuanceRequest[] {
  return [...store().values()].filter(
    (request) => request.status === "CONTRACT",
  );
}

/** 사업(신청)에 연결된, 반려되지 않은 발행 신청. 공모 조건 확정 때 발행 신청 접수 여부를 확인하는 데 쓴다. */
export function activeRequestOf(
  applicationId: string,
): IssuanceRequest | undefined {
  return activeRequestFor(applicationId);
}
