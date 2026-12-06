import { typeOf } from "@/features/contracts/store";
import { confirmedProductNos } from "@/features/offering-terms/store";
import { appendHistory } from "@/features/applications/store";
import {
  getOffering,
  listOfferings,
  OfferingRuleError,
  type Offering,
} from "@/features/offerings/store";
import {
  SEED_SETTLED_APPLICATIONS,
  getListing,
  seedSettledAt,
} from "@/features/subscriptions/store";
import { kstDateKey } from "@/shared/lib/datetime";
import {
  REG_STATUSES,
  type RegQuery,
  type RegStatus,
  type Registration,
} from "./types";

export { OfferingRuleError };

/** 전자등록 결과를 보내 주는 기관. 실제 연동 전이라 응답은 이 화면에서 직접 처리한다. */
export const DEPOSITORY = "예탁결제원";

const globalStore = globalThis as typeof globalThis & {
  __registrationStoreV4?: Map<string, Registration>;
};

/** 전자등록번호: ER-2026-00121부터 차례로 부여한다. */
function nextRegistrationNo(map: Map<string, Registration>): string {
  const used = [...map.values()]
    .map((reg) => Number.parseInt(reg.registrationNo?.slice(-5) ?? "", 10))
    .filter((value) => Number.isFinite(value));
  return `ER-2026-${String(Math.max(120, ...used) + 1).padStart(5, "0")}`;
}

/**
 * 시연 데이터: 배정까지 끝난 하늘진바이오(APP-2611-0001)와 '하늘결'(APP-2611-0020)만 전자등록이 완료된 상태로 시작한다.
 * 나머지 상품은 배정·납입이 끝나야 요청할 수 있다.
 */
function seed(): Map<string, Registration> {
  const map = new Map<string, Registration>();
  SEED_SETTLED_APPLICATIONS.forEach((appId, index) =>
    seedOne(map, appId, `ER-2026-${String(121 + index).padStart(5, "0")}`),
  );
  return map;
}

function seedOne(
  map: Map<string, Registration>,
  appId: string,
  registrationNo: string,
) {
  const productNo = confirmedProductNos().get(appId);
  const closeAt = getOffering(appId)?.record.publication?.closeAt;
  const units = finalIssuedUnits(appId);
  if (!productNo || !closeAt || !units) return;
  const requestedAt = seedSettledAt(closeAt, 7);
  const decidedAt = seedSettledAt(closeAt, 8);
  map.set(appId, {
    applicationId: appId,
    productNo,
    units,
    status: "APPROVED",
    requestedAt,
    requestedBy: "김우리",
    decidedAt,
    registrationNo,
    history: [
      { at: requestedAt, actor: "김우리", action: "전자등록 요청" },
      {
        at: new Date(Date.parse(requestedAt) + 600_000).toISOString(),
        actor: DEPOSITORY,
        action: "처리 시작",
      },
      {
        at: decidedAt,
        actor: DEPOSITORY,
        action: "전자등록 승인",
        note: registrationNo,
      },
    ],
  });
}

function store(): Map<string, Registration> {
  globalStore.__registrationStoreV4 ??= seed();
  return globalStore.__registrationStoreV4;
}

export interface RegRow {
  registration: Registration;
  offering: Offering;
}

function toRow(registration: Registration): RegRow | null {
  const offering = getOffering(registration.applicationId);
  return offering ? { registration, offering } : null;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type RegFilter = Omit<RegQuery, "status" | "page" | "size">;

function matches(row: RegRow, filter: RegFilter) {
  const { application } = row.offering.product;
  if (!includes(row.registration.productNo, filter.productNo)) return false;
  if (!includes(application.project.title, filter.title)) return false;
  if (!includes(application.company.name, filter.company)) return false;
  if (filter.type && typeOf(application) !== filter.type) return false;
  const date = kstDateKey(row.registration.requestedAt);
  return (
    (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to)
  );
}

function allRows(): RegRow[] {
  return [...store().values()]
    .map(toRow)
    .filter((row): row is RegRow => row !== null)
    .sort((a, b) =>
      b.registration.productNo.localeCompare(a.registration.productNo),
    );
}

export function searchRegistrations(query: RegQuery): {
  items: RegRow[];
  totalCount: number;
} {
  const filtered = allRows()
    .filter((row) => matches(row, query))
    .filter((row) => !query.status || row.registration.status === query.status);
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countRegistrationsByStatus(
  filter: RegFilter,
): Record<RegStatus | "ALL", number> {
  const counts = Object.fromEntries(
    [...REG_STATUSES, "ALL"].map((key) => [key, 0]),
  ) as Record<RegStatus | "ALL", number>;
  for (const row of allRows()) {
    if (!matches(row, filter)) continue;
    counts[row.registration.status] += 1;
    counts.ALL += 1;
  }
  return counts;
}

export function getRegistrationRow(productNo: string): RegRow | null {
  return (
    allRows().find((row) => row.registration.productNo === productNo) ?? null
  );
}

/**
 * 최종 발행 수량. 배정이 확정되어 발행이 성립했고(미달 취소 아님), 환불 대기가 남지 않은 상품만 값이 있다.
 * 전자등록은 이 수량으로 요청한다.
 */
export function finalIssuedUnits(applicationId: string): string | null {
  const allocation = getListing(applicationId)?.book.allocation;
  if (!allocation?.confirmedAt || allocation.outcome === "FAILED") return null;
  if (allocation.rows.some((item) => item.refundStatus === "PENDING"))
    return null;
  return BigInt(allocation.issuedUnits) > BigInt(0)
    ? allocation.issuedUnits
    : null;
}

/** 전자등록을 요청할 수 있는 상품: 증권신고 효력이 발생했고, 최종 발행 수량이 확정됐으며, 진행 중이거나 완료된 등록이 없는 것 */
export function requestableProducts(): Array<{
  productNo: string;
  offering: Offering;
  units: string;
}> {
  const productNos = confirmedProductNos();
  return listOfferings().flatMap((offering) => {
    const appId = offering.product.application.id;
    const productNo = productNos.get(appId);
    if (!productNo || offering.record.filing.status !== "EFFECTIVE") return [];
    const existing = store().get(appId);
    if (existing && existing.status !== "FAILED") return [];
    const units = finalIssuedUnits(appId);
    if (!units) return [];
    return [{ productNo, offering, units }];
  });
}

function mustGet(productNo: string): Registration {
  const registration = [...store().values()].find(
    (item) => item.productNo === productNo,
  );
  if (!registration)
    throw new OfferingRuleError("REG-404", "전자등록 요청을 찾을 수 없습니다.");
  return registration;
}

export function requestRegistration(
  productNo: string,
  actor: string,
  nowIso: string,
) {
  const target = requestableProducts().find(
    (item) => item.productNo === productNo,
  );
  if (!target) {
    throw new OfferingRuleError(
      "REG-403",
      "최종 발행 수량이 확정된 상품(배정 확정·환불 처리 완료)만 전자등록을 요청할 수 있습니다.",
    );
  }
  const appId = target.offering.product.application.id;
  const previous = store().get(appId);
  store().set(appId, {
    applicationId: appId,
    productNo,
    units: target.units,
    status: "REQUESTED",
    requestedAt: nowIso,
    requestedBy: actor,
    history: [
      ...(previous?.history ?? []),
      {
        at: nowIso,
        actor,
        action: previous ? "전자등록 재요청" : "전자등록 요청",
      },
    ],
  });
  appendHistory(appId, actor, previous ? "전자등록 재요청" : "전자등록 요청");
}

function assertInProgress(registration: Registration) {
  if (
    registration.status !== "REQUESTED" &&
    registration.status !== "PROCESSING"
  ) {
    throw new OfferingRuleError(
      "REG-409",
      "요청 또는 처리 중 상태의 건만 처리할 수 있습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.",
    );
  }
}

/** 예탁결제원 접수: 요청을 받아 처리를 시작한다. */
export function startRegistrationProcessing(productNo: string, nowIso: string) {
  const registration = mustGet(productNo);
  if (registration.status !== "REQUESTED") {
    throw new OfferingRuleError(
      "REG-409",
      "요청 상태의 건만 처리를 시작할 수 있습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.",
    );
  }
  registration.status = "PROCESSING";
  registration.history.push({
    at: nowIso,
    actor: DEPOSITORY,
    action: "처리 시작",
  });
  appendHistory(registration.applicationId, DEPOSITORY, "전자등록 처리 시작");
}

/** 예탁결제원 응답: 승인. 전자등록번호를 부여한다. */
export function approveRegistration(productNo: string, nowIso: string) {
  const registration = mustGet(productNo);
  assertInProgress(registration);
  registration.status = "APPROVED";
  registration.registrationNo = nextRegistrationNo(store());
  registration.decidedAt = nowIso;
  registration.history.push({
    at: nowIso,
    actor: DEPOSITORY,
    action: "전자등록 승인",
    note: registration.registrationNo,
  });
  appendHistory(
    registration.applicationId,
    DEPOSITORY,
    "전자등록 승인",
    registration.registrationNo,
  );
}

/** 예탁결제원 응답: 실패. 사유가 있어야 하고, 실패한 상품은 다시 요청할 수 있다. */
export function rejectRegistration(
  productNo: string,
  reason: string,
  nowIso: string,
) {
  const registration = mustGet(productNo);
  assertInProgress(registration);
  registration.status = "FAILED";
  registration.rejectReason = reason;
  registration.decidedAt = nowIso;
  registration.history.push({
    at: nowIso,
    actor: DEPOSITORY,
    action: "전자등록 실패",
    note: reason,
  });
  appendHistory(
    registration.applicationId,
    DEPOSITORY,
    "전자등록 실패",
    reason,
  );
}

/** 전자등록이 승인된 건. 토큰 발행 관리가 발행 대상으로 읽는다. */
export function listRegistered(): Array<{
  applicationId: string;
  productNo: string;
  registrationNo: string;
  decidedAt: string;
  units: string;
}> {
  return [...store().values()].flatMap((registration) =>
    registration.status === "APPROVED" &&
    registration.registrationNo &&
    registration.decidedAt
      ? [
          {
            applicationId: registration.applicationId,
            productNo: registration.productNo,
            registrationNo: registration.registrationNo,
            decidedAt: registration.decidedAt,
            units: registration.units,
          },
        ]
      : [],
  );
}
