import { PATENT_COMMERCIALIZATION_CATEGORY } from "@/features/applications/stage";
import { getApplication } from "@/features/applications/store";
import type { Application } from "@/features/applications/types";
import {
  getRequest,
  listContractRequests,
} from "@/features/issuance-requests/store";
import type { IssuanceRequest } from "@/features/issuance-requests/types";
import { kstDateKey } from "@/shared/lib/datetime";
import {
  CONTRACT_NO_PREFIX,
  CONTRACT_STATUSES,
  EDITABLE_STATUSES,
  INVESTMENT_CONTRACT_SECURITY,
  MEMO_MAX,
  PURPOSE_MAX,
  type Contract,
  type ContractQuery,
  type ContractStatus,
  type ContractType,
} from "./types";

export class ContractRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const REVIEWER = "김우리";

const PURPOSE_BY_CATEGORY: Record<string, string> = {
  [PATENT_COMMERCIALIZATION_CATEGORY]: "시제품 양산 및 시장 검증",
  "신제품 양산": "양산 설비 확충 및 초도 물량 생산",
  "콘텐츠 제작": "콘텐츠 제작비 및 마케팅",
};

const RIGHTS_BY_TYPE: Record<ContractType, string> = {
  [INVESTMENT_CONTRACT_SECURITY]: "사업 수익 배분, 주요 사업 진행 현황 보고",
  "수익증권(공동사업)": "공동사업 수익 배분, 사업 실적 정보 열람",
};

/** 콘텐츠 사업은 공동사업 수익증권, 나머지는 투자계약증권으로 구분한다. */
export function typeOf(application: Application): ContractType {
  return application.project.category === "콘텐츠 제작"
    ? "수익증권(공동사업)"
    : "투자계약증권";
}

interface SeedInput {
  seq: number;
  requestSeq: number;
  status: ContractStatus;
  draftedAt: string;
  companySharePercent: number;
  version: number;
  memo?: string;
  /** [시각, 처리, 메모, 처리자(생략하면 담당 직원)] */
  extra: Array<[string, string, string?, string?]>;
  /** 체결 시점에 유효했던 발행인 동의(시각·버전). 동의한 사람은 기업 대표다. */
  consent?: { at: string; version: number };
}

function buildContract(input: SeedInput): Contract | null {
  const request = getRequest(
    `IS-2611-${String(input.requestSeq).padStart(4, "0")}`,
  );
  const application = request
    ? getApplication(request.applicationId)
    : undefined;
  if (!request || !application) return null;
  const type = typeOf(application);
  const history = [
    {
      at: input.draftedAt,
      actor: REVIEWER,
      action: "계약 등록",
      note: `발행 신청 ${request.id} 기준으로 계약서 초안 작성`,
    },
    ...input.extra.map(([at, action, note, actor]) => ({
      at,
      actor:
        actor === "__CEO__" ? application.company.ceo : (actor ?? REVIEWER),
      action,
      note,
    })),
  ];
  return {
    id: `${CONTRACT_NO_PREFIX}${String(input.seq).padStart(4, "0")}`,
    applicationId: application.id,
    requestId: request.id,
    type,
    status: input.status,
    draftedAt: input.draftedAt,
    companySharePercent: input.companySharePercent,
    purpose:
      PURPOSE_BY_CATEGORY[application.project.category] ?? "사업 자금 운용",
    rights: RIGHTS_BY_TYPE[type],
    memo: input.memo ?? "",
    version: input.version,
    consent: input.consent
      ? { by: application.company.ceo, ...input.consent }
      : undefined,
    history,
  };
}

function createSeedContracts(): Contract[] {
  // 12/2 시연 정책: 투자자 몫 40%, 기업 몫 60%. 체결된 계약만 공모 조건 확정의 근거가 된다.
  const seeds: SeedInput[] = [
    {
      seq: 42,
      requestSeq: 7,
      status: "CHANGING",
      draftedAt: "2026-11-09T04:00:00Z",
      companySharePercent: 60,
      version: 2,
      memo: "공모 일정 조정에 따른 계약 변경 검토 중",
      extra: [
        ["2026-11-10T02:00:00Z", "기업 검토 요청"],
        ["2026-11-10T04:00:00Z", "발행인 동의", "계약서 v1", "이서준"],
        ["2026-11-10T06:00:00Z", "계약 체결 완료"],
        ["2026-11-24T04:30:00Z", "계약 변경 요청", "공모 희망 기간 조정 요청"],
        [
          "2026-11-24T04:30:00Z",
          "발행인 동의 무효",
          "계약 변경 요청으로 계약서 v1 동의 효력 상실 · 재동의 필요",
        ],
        [
          "2026-11-25T01:40:00Z",
          "계약서 수정",
          "계약서 v2 · 투자금 사용 목적 문구 보완",
        ],
      ],
    },
    {
      seq: 43,
      requestSeq: 8,
      status: "CONCLUDED",
      draftedAt: "2026-11-13T05:00:00Z",
      companySharePercent: 60,
      version: 2,
      memo: "청약 공고 등록 일정 협의 필요",
      extra: [
        ["2026-11-14T03:00:00Z", "기업 검토 요청"],
        [
          "2026-11-14T08:00:00Z",
          "계약서 수정",
          "계약서 v2 · 투자금 사용 목적 문구 보완",
        ],
        [
          "2026-11-14T08:00:00Z",
          "발행인 동의 무효",
          "수정된 새 버전(v2)에는 새 동의가 필요합니다",
        ],
        ["2026-11-15T01:00:00Z", "발행인 동의", "계약서 v2", "__CEO__"],
        ["2026-11-15T02:20:00Z", "계약 체결 완료"],
      ],
      consent: { at: "2026-11-15T01:00:00Z", version: 2 },
    },
    {
      seq: 44,
      requestSeq: 10,
      status: "CONCLUDED",
      draftedAt: "2026-11-14T06:00:00Z",
      companySharePercent: 60,
      version: 1,
      extra: [
        ["2026-11-15T02:10:00Z", "기업 검토 요청", "계약서 초안 송부"],
        ["2026-11-16T01:30:00Z", "발행인 동의", "계약서 v1", "__CEO__"],
        ["2026-11-16T03:00:00Z", "계약 체결 완료"],
      ],
      consent: { at: "2026-11-16T01:30:00Z", version: 1 },
    },
    {
      seq: 45,
      requestSeq: 14,
      status: "CONCLUDED",
      draftedAt: "2026-11-17T04:00:00Z",
      companySharePercent: 60,
      version: 1,
      memo: "사업 승인 조건·수익배분 비율 확인 완료.",
      extra: [
        ["2026-11-17T06:00:00Z", "기업 검토 요청"],
        ["2026-11-18T01:00:00Z", "발행인 동의", "계약서 v1", "__CEO__"],
        ["2026-11-18T02:00:00Z", "계약 체결 완료"],
      ],
      consent: { at: "2026-11-18T01:00:00Z", version: 1 },
    },
    {
      seq: 46,
      requestSeq: 12,
      status: "CONCLUDED",
      draftedAt: "2026-11-24T04:00:00Z",
      companySharePercent: 60,
      version: 1,
      extra: [
        ["2026-11-25T02:00:00Z", "기업 검토 요청"],
        ["2026-11-26T01:30:00Z", "발행인 동의", "계약서 v1", "__CEO__"],
        ["2026-11-26T03:00:00Z", "계약 체결 완료"],
      ],
      consent: { at: "2026-11-26T01:30:00Z", version: 1 },
    },
    {
      seq: 47,
      requestSeq: 15,
      status: "CONCLUDED",
      draftedAt: "2026-11-29T04:00:00Z",
      companySharePercent: 60,
      version: 1,
      extra: [
        ["2026-11-29T06:00:00Z", "기업 검토 요청"],
        ["2026-11-30T01:30:00Z", "발행인 동의", "계약서 v1", "__CEO__"],
        ["2026-11-30T03:00:00Z", "계약 체결 완료"],
      ],
      consent: { at: "2026-11-30T01:30:00Z", version: 1 },
    },
  ];
  return seeds
    .map(buildContract)
    .filter((contract): contract is Contract => contract !== null);
}

const globalStore = globalThis as typeof globalThis & {
  __contractStoreV4?: Map<string, Contract>;
};

function store(): Map<string, Contract> {
  if (!globalStore.__contractStoreV4) {
    globalStore.__contractStoreV4 = new Map(
      createSeedContracts().map((contract) => [contract.id, contract]),
    );
  }
  return globalStore.__contractStoreV4;
}

export interface ContractRow {
  contract: Contract;
  application: Application;
  request: IssuanceRequest;
}

function toRow(contract: Contract): ContractRow | null {
  const application = getApplication(contract.applicationId);
  const request = getRequest(contract.requestId);
  return application && request ? { contract, application, request } : null;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type ContractFilter = Omit<ContractQuery, "status">;

function matches(row: ContractRow, filter: ContractFilter) {
  if (!includes(row.application.project.title, filter.title)) return false;
  if (!includes(row.application.company.name, filter.company)) return false;
  if (filter.type && row.contract.type !== filter.type) return false;
  const date = kstDateKey(row.contract.draftedAt);
  return (
    (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to)
  );
}

function allRows(): ContractRow[] {
  return [...store().values()]
    .map(toRow)
    .filter((row): row is ContractRow => row !== null)
    .sort((a, b) => b.contract.id.localeCompare(a.contract.id));
}

export function searchContracts(query: ContractQuery): ContractRow[] {
  return allRows()
    .filter((row) => matches(row, query))
    .filter((row) => !query.status || row.contract.status === query.status);
}

export function countContractsByStatus(
  filter: ContractFilter,
): Record<ContractStatus | "ALL", number> {
  const counts = Object.fromEntries(
    [...CONTRACT_STATUSES, "ALL"].map((key) => [key, 0]),
  ) as Record<ContractStatus | "ALL", number>;
  for (const row of allRows()) {
    if (!matches(row, filter)) continue;
    counts[row.contract.status] += 1;
    counts.ALL += 1;
  }
  return counts;
}

/** 사업(신청)에 연결된 투자계약. 공모 조건 확정 때 체결 여부와 계약 버전을 확인하는 데 쓴다. */
export function contractOf(applicationId: string): Contract | undefined {
  return [...store().values()].find(
    (contract) => contract.applicationId === applicationId,
  );
}

export function getContractRow(id: string): ContractRow | null {
  const contract = store().get(id);
  return contract ? toRow(contract) : null;
}

/** 계약 단계로 이동했지만 아직 계약서가 없는 발행 신청 */
export function registerableRequests(): IssuanceRequest[] {
  const used = new Set(
    [...store().values()].map((contract) => contract.requestId),
  );
  return listContractRequests().filter((request) => !used.has(request.id));
}

function mustGet(id: string): Contract {
  const contract = store().get(id);
  if (!contract)
    throw new ContractRuleError("CTR-404", "투자계약을 찾을 수 없습니다.");
  return contract;
}

function assertStatus(
  contract: Contract,
  allowed: ContractStatus[],
  action: string,
) {
  if (!allowed.includes(contract.status)) {
    throw new ContractRuleError(
      "CTR-409",
      `현재 상태에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

function record(
  contract: Contract,
  actor: string,
  action: string,
  note?: string,
) {
  contract.history.push({ at: new Date().toISOString(), actor, action, note });
}

function assertShare(percent: number) {
  if (!Number.isInteger(percent) || percent < 1 || percent > 99) {
    throw new ContractRuleError(
      "CTR-001",
      "기업 수익배분 비율은 1~99 사이의 정수로 입력해 주세요.",
    );
  }
}

export function createContract(
  requestId: string,
  companySharePercent: number,
  actor: string,
): Contract {
  assertShare(companySharePercent);
  const request = getRequest(requestId);
  if (!request || request.status !== "CONTRACT") {
    throw new ContractRuleError(
      "CTR-403",
      "계약 단계로 이동한 발행 신청만 계약을 등록할 수 있습니다.",
    );
  }
  const existing = [...store().values()].find(
    (contract) => contract.requestId === requestId,
  );
  if (existing) {
    throw new ContractRuleError(
      "CTR-409",
      `이미 등록된 계약이 있습니다 (${existing.id}).`,
    );
  }
  const application = getApplication(request.applicationId);
  if (!application)
    throw new ContractRuleError("CTR-404", "연결된 사업을 찾을 수 없습니다.");

  const nextSeq =
    Math.max(
      0,
      ...[...store().keys()].map(
        (key) => Number.parseInt(key.slice(-4), 10) || 0,
      ),
    ) + 1;
  const type = typeOf(application);
  const now = new Date().toISOString();
  const contract: Contract = {
    id: `${CONTRACT_NO_PREFIX}${String(nextSeq).padStart(4, "0")}`,
    applicationId: application.id,
    requestId,
    type,
    status: "DRAFT",
    draftedAt: now,
    companySharePercent,
    purpose:
      PURPOSE_BY_CATEGORY[application.project.category] ?? "사업 자금 운용",
    rights: RIGHTS_BY_TYPE[type],
    memo: "",
    version: 1,
    history: [
      {
        at: now,
        actor,
        action: "계약 등록",
        note: `발행 신청 ${request.id} 기준으로 계약서 초안 작성`,
      },
    ],
  };
  store().set(contract.id, contract);
  return contract;
}

export function updateTerms(
  id: string,
  companySharePercent: number,
  purpose: string,
  actor: string,
) {
  const contract = mustGet(id);
  assertStatus(contract, EDITABLE_STATUSES, "계약서를 수정");
  assertShare(companySharePercent);
  const trimmed = purpose.trim();
  if (trimmed === "")
    throw new ContractRuleError("CTR-001", "투자금 사용 목적을 입력해 주세요.");
  if (trimmed.length > PURPOSE_MAX) {
    throw new ContractRuleError(
      "CTR-001",
      `투자금 사용 목적은 ${PURPOSE_MAX}자 이내로 입력해 주세요.`,
    );
  }
  if (
    companySharePercent === contract.companySharePercent &&
    trimmed === contract.purpose
  )
    return;
  contract.companySharePercent = companySharePercent;
  contract.purpose = trimmed;
  const previous = contract.consent;
  contract.version += 1;
  record(contract, actor, "계약서 수정", `계약서 v${contract.version}`);
  if (previous) {
    // 수정된 새 버전에는 새 동의가 필요하다.
    contract.consent = undefined;
    record(
      contract,
      actor,
      "발행인 동의 무효",
      `수정된 새 버전(v${contract.version})에는 새 동의가 필요합니다`,
    );
  }
}

export function requestReview(id: string, actor: string) {
  const contract = mustGet(id);
  assertStatus(contract, ["DRAFT"], "기업 검토를 요청");
  contract.status = "OFFERED";
  record(contract, actor, "기업 검토 요청", "계약서 초안 송부");
}

/**
 * 발행인의 모의 동의 수신(기업 웹이 호출). 동의는 대상 계약 버전에만 적용한다.
 * 권한 있는 발행인 담당자(기업 대표)만 동의할 수 있고, 같은 버전에 다시 와도 한 번만 기록한다.
 */
export function receiveConsent(
  id: string,
  input: { consentedBy: string; version: number },
  nowIso: string,
): { replayed: boolean } {
  const contract = mustGet(id);
  assertStatus(contract, ["OFFERED", "CHANGING"], "발행인 동의 접수");
  const application = getApplication(contract.applicationId);
  if (!application)
    throw new ContractRuleError("CTR-404", "연결된 사업을 찾을 수 없습니다.");
  if (input.consentedBy.trim() !== application.company.ceo) {
    throw new ContractRuleError(
      "CTR-403",
      "권한 있는 발행인 담당자만 계약에 동의할 수 있습니다.",
    );
  }
  if (input.version !== contract.version) {
    throw new ContractRuleError(
      "CTR-412",
      `동의는 현재 계약 버전(v${contract.version})에만 적용됩니다. 요청 버전: v${input.version}`,
    );
  }
  if (contract.consent?.version === contract.version) return { replayed: true };
  contract.consent = {
    by: application.company.ceo,
    at: nowIso,
    version: contract.version,
  };
  record(
    contract,
    application.company.ceo,
    "발행인 동의",
    `계약서 v${contract.version}`,
  );
  return { replayed: false };
}

export function completeSigning(id: string, actor: string) {
  const contract = mustGet(id);
  assertStatus(contract, ["OFFERED", "CHANGING"], "계약 체결을 완료");
  if (contract.consent?.version !== contract.version) {
    throw new ContractRuleError(
      "CTR-412",
      `발행인의 동의가 필요합니다. 현재 계약서 v${contract.version}에 대한 동의가 아직 없습니다.`,
    );
  }
  contract.status = "CONCLUDED";
  record(contract, actor, "계약 체결 완료");
}

export function requestChange(id: string, reason: string, actor: string) {
  const contract = mustGet(id);
  assertStatus(contract, ["CONCLUDED"], "계약 변경을 요청");
  const previousConsent = contract.consent;
  contract.status = "CHANGING";
  contract.consent = undefined;
  record(contract, actor, "계약 변경 요청", reason);
  if (previousConsent) {
    record(
      contract,
      actor,
      "발행인 동의 무효",
      `계약 변경 요청으로 계약서 v${previousConsent.version} 동의 효력 상실 · 재동의 필요`,
    );
  }
}

export function saveMemo(id: string, memo: string, actor: string) {
  const contract = mustGet(id);
  const trimmed = memo.trim();
  if (trimmed.length > MEMO_MAX) {
    throw new ContractRuleError(
      "CTR-001",
      `담당자 메모는 ${MEMO_MAX}자 이내로 입력해 주세요.`,
    );
  }
  if (trimmed === contract.memo) return;
  contract.memo = trimmed;
  record(contract, actor, "담당자 메모 저장");
}
