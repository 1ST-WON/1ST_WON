import { formatKstDateTime, kstDateKey } from "@/shared/lib/datetime";
import { amountForUnits, formatUnits, formatWon } from "@/shared/lib/money";
import { formatBp } from "@/shared/lib/percent";
import type { UploadedFileInfo } from "@/shared/lib/upload";
import { appendHistory } from "@/features/applications/store";
import { ensureTermsSeeded } from "@/features/offering-terms/store";
import {
  FILING_LOCK_REASON,
  getProduct,
  isProductReady,
  listProducts,
  setProductLock,
  type Product,
} from "@/features/products/store";
import {
  DUE_DILIGENCE_RESULT_LABELS,
  FILING_STATUS_LABELS,
  type DueDiligenceMethod,
  type DueDiligenceResult,
  type FilingStatus,
  type OfferingRecord,
  type PublicationCondition,
  type PublicationPhase,
} from "./types";

export class OfferingRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** 모의 금융위원회 응답의 처리자 이름 */
export const MOCK_REGULATOR = "금융위원회";

const globalStore = globalThis as typeof globalThis & {
  __offeringStoreV7?: Map<string, OfferingRecord>;
};

function emptyRecord(applicationId: string): OfferingRecord {
  return { applicationId, filing: { status: "DRAFT", memo: "", events: [] } };
}

const DAY_MS = 86_400_000;

/** 서버가 켜진 시각 기준 상대 시각. 예시 데이터의 청약 기간이 항상 의미 있게 보이도록 한다. */
function daysFromNow(days: number, base: number): string {
  return new Date(base + days * DAY_MS).toISOString().replace(/\.\d{3}Z$/, "Z");
}

interface SeedOffering {
  applicationId: string;
  /** 서버 시작 시각 기준 일 단위 일정 */
  schedule: {
    submitted: number;
    accepted: number;
    effective: number;
    open: number;
    close: number;
  };
  riskNotice: string;
  /** "ready": 증권신고 효력까지 마치고 투자설명서만 등록된 공개 준비 상태(실사 기록·공개 예약 없음) */
  stage?: "ready";
}

const SEED_RISK_NOTICE = `이 상품은 예금자보호법에 따라 보호되지 않으며, 투자원금의 전부 또는 일부를 잃을 수 있습니다.
수익은 사업 성과에 따라 달라지며 확정된 수익을 보장하지 않습니다.
투자계약증권은 유통 시장이 제한되어 원하는 시점에 처분하기 어려울 수 있습니다.`;

// APP-2611-0001: 청약 기간 종료(초과 청약) → 배정·환불·발행 시연
// APP-2611-0003: 청약 진행 중 → 청약 현황·모의 청약 시연
// APP-2611-0020: 청약 기간 종료(모집 좌수와 같은 청약) → 마감·성립 판정·발행 시연
const SEED_OFFERINGS: SeedOffering[] = [
  {
    applicationId: "APP-2611-0001",
    schedule: {
      submitted: -16,
      accepted: -15,
      effective: -9,
      open: -7,
      close: -1,
    },
    riskNotice: SEED_RISK_NOTICE,
  },
  {
    applicationId: "APP-2611-0003",
    schedule: {
      submitted: -12,
      accepted: -11,
      effective: -5,
      open: -2,
      close: 5,
    },
    riskNotice: SEED_RISK_NOTICE,
  },
  {
    applicationId: "APP-2611-0018",
    schedule: {
      submitted: -10,
      accepted: -9,
      effective: -4,
      open: 2,
      close: 9,
    },
    riskNotice: SEED_RISK_NOTICE,
  },
  {
    applicationId: "APP-2611-0016",
    schedule: {
      submitted: -8,
      accepted: -7,
      effective: -3,
      open: 4,
      close: 11,
    },
    riskNotice: SEED_RISK_NOTICE,
    stage: "ready",
  },
  {
    applicationId: "APP-2611-0020",
    schedule: {
      submitted: -14,
      accepted: -13,
      effective: -8,
      open: -6,
      close: -1,
    },
    riskNotice: SEED_RISK_NOTICE,
  },
];

function seedRecords(): Map<string, OfferingRecord> {
  // 발행·공모 조건을 확정한 상품만 공개 대상이므로, 조건 관리의 예시 데이터를 먼저 만든다.
  ensureTermsSeeded();
  const seeded = new Map<string, OfferingRecord>();
  const base = Date.now();
  for (const seed of SEED_OFFERINGS) {
    const product = getProduct(seed.applicationId);
    if (!product || !isProductReady(product.settings)) continue;
    const { application } = product;
    // 증권신고서가 제출된 상품은 상품 설정을 잠근다.
    if (!product.settings.lockedReason)
      setProductLock(application.id, FILING_LOCK_REASON);
    const at = (days: number) => daysFromNow(days, base);
    const { schedule } = seed;
    // "ready" 상품은 증권신고서가 아직 심사 중(제출 후 효력 발생 전)이다.
    const reviewing = seed.stage === "ready";
    const record: OfferingRecord = {
      applicationId: application.id,
      filing: {
        status: reviewing ? "SUBMITTED" : "EFFECTIVE",
        memo: "투자계약증권 증권신고서 최초 제출",
        document: {
          name: `증권신고서_${application.company.name}.pdf`,
          sizeBytes: "3482113",
          uploadedAt: at(schedule.submitted),
        },
        receiptNo: `FSC-${at(schedule.submitted).slice(0, 10).replaceAll("-", "")}-${application.id.slice(-4)}`,
        submittedAt: at(schedule.submitted),
        acceptedAt: reviewing ? undefined : at(schedule.accepted),
        effectiveAt: reviewing ? undefined : at(schedule.effective),
        events: [
          { at: at(schedule.submitted), status: "SUBMITTED", actor: "박심사" },
          ...(reviewing
            ? []
            : [
                {
                  at: at(schedule.accepted),
                  status: "ACCEPTED" as const,
                  actor: MOCK_REGULATOR,
                },
                {
                  at: at(schedule.effective),
                  status: "EFFECTIVE" as const,
                  actor: MOCK_REGULATOR,
                },
              ]),
        ],
      },
      dueDiligence:
        seed.stage === "ready"
          ? undefined
          : {
              conductedOn: at(schedule.effective - 1).slice(0, 10),
              method: "ON_SITE",
              findings:
                "사업장·생산 설비 확인, 계약서 원본과 재무 자료 대조 결과 이상 없음",
              result: "NO_ISSUE",
              recordedBy: "박심사",
              recordedAt: at(schedule.effective - 1),
            },
    };
    const minimumConditions = minimumConditionsFor(product);
    if (minimumConditions) {
      record.prospectus = {
        version: 1,
        summary: application.project.summary,
        riskNotice: seed.riskNotice,
        minimumConditions,
        document: {
          name: `투자설명서_${application.company.name}.pdf`,
          sizeBytes: "2210334",
          uploadedAt: at(schedule.effective),
        },
        registeredBy: "박심사",
        registeredAt: at(schedule.effective),
      };
      if (seed.stage !== "ready")
        record.publication = {
          openAt: at(schedule.open),
          closeAt: at(schedule.close),
          scheduledBy: "박심사",
          scheduledAt: at(schedule.effective),
        };
    }
    seeded.set(application.id, record);
  }
  return seeded;
}

function store(): Map<string, OfferingRecord> {
  globalStore.__offeringStoreV7 ??= seedRecords();
  return globalStore.__offeringStoreV7;
}

export interface Offering {
  product: Product;
  record: OfferingRecord;
}

function recordOf(applicationId: string): OfferingRecord {
  const map = store();
  let record = map.get(applicationId);
  if (!record) {
    record = emptyRecord(applicationId);
    map.set(applicationId, record);
  }
  return record;
}

export function getOffering(applicationId: string): Offering | undefined {
  const product = getProduct(applicationId);
  if (!product) return undefined;
  return { product, record: recordOf(applicationId) };
}

export function listOfferings(): Offering[] {
  return listProducts().map((product) => ({
    product,
    record: recordOf(product.application.id),
  }));
}

function mustGet(applicationId: string): Offering {
  const offering = getOffering(applicationId);
  if (!offering)
    throw new OfferingRuleError("OFR-404", "승인된 상품이 아닙니다.");
  return offering;
}

// ── 공개 단계 ───────────────────────────────────────────────

export function publicationPhase(
  record: OfferingRecord,
  nowIso: string,
): PublicationPhase {
  const publication = record.publication;
  if (!publication) return "NOT_SCHEDULED";
  if (nowIso < publication.openAt) return "SCHEDULED";
  if (nowIso < publication.closeAt) return "OPEN";
  return "CLOSED";
}

function assertNotPublished(record: OfferingRecord, what: string) {
  if (record.publication) {
    throw new OfferingRuleError(
      "OFR-423",
      `공개 예약된 상품은 ${what}할 수 없습니다. 공개 예약을 먼저 취소해 주세요.`,
    );
  }
}

// ── 최소 성립 조건 고지문 (SEC-016) ───────────────────────────

/** 발행 조건과 공동사업 구조로 최소 성립 조건 고지문을 만든다. 둘 중 하나라도 없으면 null. */
export function minimumConditionsFor(product: Product): string[] | null {
  const { terms, structure } = product.settings;
  if (!terms || !structure) return null;
  return [
    `최소 성립 비율은 ${terms.minSuccessRatePercent}%이며, 최소 성립 좌수는 ${formatUnits(terms.minUnits)}(${formatWon(
      amountForUnits(terms.minUnits, terms.unitPriceWon),
    )})입니다.`,
    `청약 마감 시 유효 청약 좌수가 모집 좌수(${formatUnits(terms.units)})에 못 미치면 모집을 취소하고 청약증거금을 전액 환불합니다.`,
    "부분 발행은 하지 않습니다. (12/2 시연 정책)",
    `투자자 몫 수익배분 비율은 ${formatBp(structure.investorShareBp)}이며, 나머지는 기업 몫입니다.`,
  ];
}

export function isProspectusCurrent(offering: Offering): boolean {
  const { prospectus } = offering.record;
  const current = minimumConditionsFor(offering.product);
  return Boolean(
    prospectus &&
    current &&
    prospectus.minimumConditions.join("\n") === current.join("\n"),
  );
}

// ── 공개 조건 5종 (SEC-017) ─────────────────────────────────

export function publicationConditions(
  offering: Offering,
): PublicationCondition[] {
  const { product, record } = offering;
  const { filing, prospectus, dueDiligence } = record;
  const ipStatus = product.application.ipValuation.status;
  const { terms, structure, subscriptionLimit } = product.settings;
  const productDone = [terms, structure, subscriptionLimit].filter(
    Boolean,
  ).length;
  const prospectusCurrent = isProspectusCurrent(offering);

  return [
    {
      key: "filing",
      label: "증권신고서 효력 발생",
      met: filing.status === "EFFECTIVE",
      detail: FILING_STATUS_LABELS[filing.status],
    },
    {
      key: "ip-valuation",
      label: "IP 가치평가 승인",
      met: ipStatus === "APPROVED",
      detail: ipStatus === "APPROVED" ? "승인 완료" : "미승인",
    },
    {
      key: "product",
      label: "상품 설정 확정",
      met: productDone === 3,
      detail: `${productDone} / 3단계 완료`,
    },
    {
      key: "prospectus",
      label: "투자설명서 등록",
      met: prospectusCurrent,
      detail: !prospectus
        ? "미등록"
        : prospectusCurrent
          ? "등록 완료"
          : "발행 조건 변경 · 재등록 필요",
    },
    {
      key: "due-diligence",
      label: "실사 기록 완료",
      met: dueDiligence?.result === "NO_ISSUE",
      detail: dueDiligence
        ? DUE_DILIGENCE_RESULT_LABELS[dueDiligence.result]
        : "미기록",
    },
  ];
}

// ── 증권신고서 (SEC-015) ────────────────────────────────────

const DRAFT_EDITABLE: FilingStatus[] = ["DRAFT", "CORRECTION_REQUESTED"];

function filingEvent(
  offering: Offering,
  status: FilingStatus,
  actor: string,
  note?: string,
) {
  const { filing } = offering.record;
  const at = new Date().toISOString();
  filing.status = status;
  filing.events.push({ at, status, actor, note });
  appendHistory(
    offering.product.application.id,
    actor,
    `증권신고서 ${FILING_STATUS_LABELS[status]}`,
    note,
  );
  return at;
}

export function saveFilingDraft(
  applicationId: string,
  input: { memo: string; document?: UploadedFileInfo },
  actor: string,
) {
  const { record } = mustGet(applicationId);
  if (!DRAFT_EDITABLE.includes(record.filing.status)) {
    throw new OfferingRuleError(
      "OFR-409",
      "제출된 증권신고서는 수정할 수 없습니다.",
    );
  }
  record.filing.memo = input.memo;
  if (input.document) record.filing.document = input.document;
  appendHistory(
    applicationId,
    actor,
    "증권신고서 초안 저장",
    input.document?.name,
  );
}

export function submitFiling(applicationId: string, actor: string) {
  const offering = mustGet(applicationId);
  const { filing } = offering.record;
  if (!DRAFT_EDITABLE.includes(filing.status)) {
    throw new OfferingRuleError("OFR-409", "이미 제출된 증권신고서입니다.");
  }
  if (!isProductReady(offering.product.settings)) {
    throw new OfferingRuleError(
      "OFR-001",
      "상품 설정(발행 조건·공동사업 구조·청약한도)을 모두 마친 뒤 제출할 수 있습니다.",
    );
  }
  if (!filing.document) {
    throw new OfferingRuleError(
      "OFR-002",
      "증권신고서 파일(PDF)을 첨부해 주세요.",
    );
  }

  const resubmission = filing.status === "CORRECTION_REQUESTED";
  filing.receiptNo = `FSC-${kstDateKey(new Date().toISOString()).replaceAll("-", "")}-${applicationId.slice(-4)}${
    resubmission
      ? `-R${filing.events.filter((event) => event.status === "SUBMITTED").length}`
      : ""
  }`;
  filing.correctionReason = undefined;
  filing.submittedAt = filingEvent(
    offering,
    "SUBMITTED",
    actor,
    resubmission ? "정정 신고서 제출" : filing.receiptNo,
  );
  setProductLock(applicationId, FILING_LOCK_REASON);
}

export type MockFilingResponse =
  "ACCEPT" | "REQUEST_CORRECTION" | "MAKE_EFFECTIVE";

/** 모의 금융위원회 응답. 실제 연동 시 이 함수를 외부 응답 수신 처리로 바꾼다. */
export function applyMockFilingResponse(
  applicationId: string,
  response: MockFilingResponse,
  reason?: string,
) {
  const offering = mustGet(applicationId);
  const { filing } = offering.record;

  if (response === "ACCEPT" || response === "REQUEST_CORRECTION") {
    if (filing.status !== "SUBMITTED") {
      throw new OfferingRuleError(
        "OFR-409",
        "심사 중인 증권신고서가 아닙니다.",
      );
    }
    if (response === "ACCEPT") {
      filing.acceptedAt = filingEvent(offering, "ACCEPTED", MOCK_REGULATOR);
      return;
    }
    if (!reason?.trim())
      throw new OfferingRuleError("OFR-003", "정정 요구 사유를 입력해 주세요.");
    filing.correctionReason = reason.trim();
    filingEvent(
      offering,
      "CORRECTION_REQUESTED",
      MOCK_REGULATOR,
      filing.correctionReason,
    );
    setProductLock(applicationId, undefined);
    return;
  }

  if (filing.status !== "ACCEPTED") {
    throw new OfferingRuleError(
      "OFR-409",
      "수리된 증권신고서만 효력이 발생할 수 있습니다.",
    );
  }
  filing.effectiveAt = filingEvent(offering, "EFFECTIVE", MOCK_REGULATOR);
}

// ── 투자설명서 (SEC-016) ────────────────────────────────────

export function registerProspectus(
  applicationId: string,
  input: { summary: string; riskNotice: string; document?: UploadedFileInfo },
  actor: string,
) {
  const offering = mustGet(applicationId);
  const { record } = offering;
  assertNotPublished(record, "투자설명서를 수정");
  const minimumConditions = minimumConditionsFor(offering.product);
  if (!minimumConditions) {
    throw new OfferingRuleError(
      "OFR-010",
      "발행 조건과 공동사업 구조를 먼저 확정해 주세요. 최소 성립 조건 고지문을 만들 수 없습니다.",
    );
  }
  const document = input.document ?? record.prospectus?.document;
  if (!document)
    throw new OfferingRuleError(
      "OFR-011",
      "투자설명서 파일(PDF)을 첨부해 주세요.",
    );

  record.prospectus = {
    version: (record.prospectus?.version ?? 0) + 1,
    summary: input.summary,
    riskNotice: input.riskNotice,
    minimumConditions,
    document,
    registeredBy: actor,
    registeredAt: new Date().toISOString(),
  };
  appendHistory(applicationId, actor, "투자설명서 등록", document.name);
}

// ── 실사 기록 ───────────────────────────────────────────────

export function recordDueDiligence(
  applicationId: string,
  input: {
    conductedOn: string;
    method: DueDiligenceMethod;
    findings: string;
    result: DueDiligenceResult;
  },
  actor: string,
) {
  const { record } = mustGet(applicationId);
  assertNotPublished(record, "실사 기록을 수정");
  if (input.conductedOn > kstDateKey(new Date().toISOString())) {
    throw new OfferingRuleError(
      "OFR-020",
      "실사일은 오늘 이후로 입력할 수 없습니다.",
    );
  }
  record.dueDiligence = {
    ...input,
    recordedBy: actor,
    recordedAt: new Date().toISOString(),
  };
  appendHistory(
    applicationId,
    actor,
    "실사 기록",
    `${input.conductedOn} · ${DUE_DILIGENCE_RESULT_LABELS[input.result]}`,
  );
}

// ── 상품 공개 (SEC-017) ─────────────────────────────────────

export function schedulePublication(
  applicationId: string,
  input: { openAt: string; closeAt: string },
  actor: string,
  nowIso = new Date().toISOString(),
) {
  const offering = mustGet(applicationId);
  const { record } = offering;
  if (record.publication)
    throw new OfferingRuleError("OFR-409", "이미 공개 예약된 상품입니다.");

  const unmet = publicationConditions(offering).filter(
    (condition) => !condition.met,
  );
  if (unmet.length > 0) {
    throw new OfferingRuleError(
      "OFR-030",
      `공개 조건을 충족하지 않아 공개할 수 없습니다: ${unmet.map((condition) => condition.label).join(", ")}`,
    );
  }
  if (input.openAt <= nowIso)
    throw new OfferingRuleError(
      "OFR-031",
      "청약 개시 일시는 지금 이후여야 합니다.",
    );
  if (input.closeAt <= input.openAt) {
    throw new OfferingRuleError(
      "OFR-032",
      "청약 마감 일시는 개시 일시 이후여야 합니다.",
    );
  }
  const effectiveAt = record.filing.effectiveAt;
  if (effectiveAt && input.openAt < effectiveAt) {
    throw new OfferingRuleError(
      "OFR-033",
      "청약 개시 일시는 증권신고서 효력 발생 이후여야 합니다.",
    );
  }

  record.publication = { ...input, scheduledBy: actor, scheduledAt: nowIso };
  appendHistory(
    applicationId,
    actor,
    "상품 공개 예약",
    `청약 ${formatKstDateTime(input.openAt)} ~ ${formatKstDateTime(input.closeAt)}`,
  );
}

export function cancelPublication(
  applicationId: string,
  actor: string,
  nowIso = new Date().toISOString(),
) {
  const { record } = mustGet(applicationId);
  if (publicationPhase(record, nowIso) !== "SCHEDULED") {
    throw new OfferingRuleError(
      "OFR-409",
      "청약 개시 전 공개 예약만 취소할 수 있습니다.",
    );
  }
  record.publication = undefined;
  appendHistory(applicationId, actor, "상품 공개 예약 취소");
}

// ── MTS 노출 (GET /api/v1/products/{id}) ─────────────────────

export interface MtsProductDetail {
  id: string;
  title: string;
  companyName: string;
  category: string;
  totalAmountWon: string;
  unitPriceWon: string;
  units: string;
  minSuccessRatePercent: string;
  minUnits: string;
  investorShareBp: string;
  perInvestorLimitWon: string;
  eligibleInvestorType: "INDIVIDUAL";
  subscriptionOpenAt: string;
  subscriptionCloseAt: string;
  phase: PublicationPhase;
  subscribable: boolean;
  prospectus: {
    version: number;
    summary: string;
    riskNotice: string;
    minimumConditions: string[];
  };
}

/** 공개 예약된 상품만 MTS에 노출한다. 개인정보는 넣지 않는다. */
export function mtsProductDetail(
  applicationId: string,
  nowIso: string,
): MtsProductDetail | undefined {
  const offering = getOffering(applicationId);
  const publication = offering?.record.publication;
  const prospectus = offering?.record.prospectus;
  const { terms, structure, subscriptionLimit } =
    offering?.product.settings ?? {};
  if (
    !offering ||
    !publication ||
    !prospectus ||
    !terms ||
    !structure ||
    !subscriptionLimit
  )
    return undefined;

  const { application } = offering.product;
  const phase = publicationPhase(offering.record, nowIso);
  return {
    id: application.id,
    title: application.project.title,
    companyName: application.company.name,
    category: application.project.category,
    totalAmountWon: terms.totalAmountWon,
    unitPriceWon: terms.unitPriceWon,
    units: terms.units,
    minSuccessRatePercent: terms.minSuccessRatePercent,
    minUnits: terms.minUnits,
    investorShareBp: structure.investorShareBp,
    perInvestorLimitWon: subscriptionLimit.perInvestorLimitWon,
    eligibleInvestorType: "INDIVIDUAL",
    subscriptionOpenAt: publication.openAt,
    subscriptionCloseAt: publication.closeAt,
    phase,
    subscribable: phase === "OPEN",
    prospectus: {
      version: prospectus.version,
      summary: prospectus.summary,
      riskNotice: prospectus.riskNotice,
      minimumConditions: prospectus.minimumConditions,
    },
  };
}
