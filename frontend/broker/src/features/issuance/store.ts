import { formatUnits } from "@/shared/lib/money";
import { appendHistory } from "@/features/applications/store";
import { getListing, type Listing } from "@/features/subscriptions/store";
import type {
  IssuanceRecord,
  IssuanceRequest,
  IssuanceRequestStatus,
  Registration,
} from "./types";

export class IssuanceRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const MOCK_KOSTO = "KoSTO";
export const MOCK_DEPOSITORY = "예탁결제원";

const globalStore = globalThis as typeof globalThis & {
  __issuanceStore?: Map<string, IssuanceRecord>;
};

function store(): Map<string, IssuanceRecord> {
  globalStore.__issuanceStore ??= new Map();
  return globalStore.__issuanceStore;
}

export interface Issuance {
  listing: Listing;
  record: IssuanceRecord;
}

export function getIssuance(applicationId: string): Issuance | undefined {
  const listing = getListing(applicationId);
  if (!listing) return undefined;
  const map = store();
  let record = map.get(applicationId);
  if (!record) {
    record = { applicationId, requests: [] };
    map.set(applicationId, record);
  }
  return { listing, record };
}

export function latestRequest(
  record: IssuanceRecord,
): IssuanceRequest | undefined {
  return record.requests.at(-1);
}

/** 발행 요청 가능 여부. 배정 확정 = 증거금에서 차감해 납입 완료로 본다(증거금 100%). */
export function issuanceReadiness(issuance: Issuance): {
  ready: boolean;
  reason?: string;
} {
  const allocation = issuance.listing.book.allocation;
  if (!allocation?.confirmedAt)
    return { ready: false, reason: "배정 결과가 확정되지 않았습니다." };
  if (allocation.outcome === "FAILED")
    return { ready: false, reason: "모집이 취소되어 발행하지 않습니다." };
  return { ready: true };
}

function mustGet(applicationId: string): Issuance {
  const issuance = getIssuance(applicationId);
  if (!issuance)
    throw new IssuanceRuleError("ISS-404", "공개된 상품이 아닙니다.");
  return issuance;
}

function pushEvent(
  request: IssuanceRequest,
  status: IssuanceRequestStatus,
  actor: string,
  note?: string,
) {
  request.status = status;
  request.events.push({ at: new Date().toISOString(), status, actor, note });
}

// ── SEC-024 발행 요청 ──────────────────────────────────────

/**
 * KoSTO에 배정 합계 좌수만큼 발행을 요청한다.
 * 같은 Idempotency-Key로 다시 오면 새 요청을 만들지 않고 기존 요청을 돌려준다.
 * 진행 중이거나 완료된 요청이 있으면 거절하고, 실패한 경우에만 다시 요청할 수 있다.
 */
export function requestIssuance(
  applicationId: string,
  idempotencyKey: string,
  actor: string,
): IssuanceRequest {
  const issuance = mustGet(applicationId);
  const { record } = issuance;
  if (!idempotencyKey)
    throw new IssuanceRuleError("ISS-400", "Idempotency-Key가 필요합니다.");

  const duplicate = record.requests.find(
    (request) => request.idempotencyKey === idempotencyKey,
  );
  if (duplicate) return duplicate;

  const readiness = issuanceReadiness(issuance);
  if (!readiness.ready)
    throw new IssuanceRuleError(
      "ISS-001",
      readiness.reason ?? "발행 요청을 할 수 없습니다.",
    );

  const latest = latestRequest(record);
  if (latest && latest.status !== "FAILED") {
    throw new IssuanceRuleError(
      "ISS-409",
      latest.status === "COMPLETED"
        ? "이미 발행이 완료되었습니다."
        : "처리 중인 발행 요청이 있습니다.",
    );
  }

  const units = issuance.listing.book.allocation?.issuedUnits ?? "0";
  const request: IssuanceRequest = {
    requestId: `KOSTO-${applicationId.slice(-4)}-${String(record.requests.length + 1).padStart(3, "0")}`,
    idempotencyKey,
    units,
    status: "RECEIVED",
    requestedBy: actor,
    requestedAt: new Date().toISOString(),
    events: [],
  };
  pushEvent(request, "RECEIVED", actor, latest ? "실패 후 재요청" : undefined);
  record.requests.push(request);
  appendHistory(
    applicationId,
    actor,
    latest ? "발행 재요청" : "발행 요청",
    `${request.requestId} · ${formatUnits(units)}`,
  );
  return request;
}

export type MockKostoResponse = "PROCESSING" | "COMPLETE" | "FAIL";

/** 모의 KoSTO 응답. 실제 연동 시 응답 수신 처리로 바꾼다. */
export function applyMockKostoResponse(
  applicationId: string,
  response: MockKostoResponse,
  reason?: string,
) {
  const issuance = mustGet(applicationId);
  const latest = latestRequest(issuance.record);
  if (!latest) throw new IssuanceRuleError("ISS-404", "발행 요청이 없습니다.");

  if (response === "PROCESSING") {
    if (latest.status !== "RECEIVED")
      throw new IssuanceRuleError("ISS-409", "접수 상태의 요청이 아닙니다.");
    pushEvent(latest, "PROCESSING", MOCK_KOSTO);
    return;
  }
  if (latest.status !== "PROCESSING")
    throw new IssuanceRuleError("ISS-409", "처리 중인 요청이 아닙니다.");

  if (response === "FAIL") {
    const note = reason?.trim() || "KoSTO 처리 실패";
    latest.failureReason = note;
    pushEvent(latest, "FAILED", MOCK_KOSTO, note);
    appendHistory(
      applicationId,
      MOCK_KOSTO,
      "발행 실패",
      `${latest.requestId} · ${note}`,
    );
    return;
  }

  pushEvent(latest, "COMPLETED", MOCK_KOSTO);
  appendHistory(
    applicationId,
    MOCK_KOSTO,
    "발행 완료",
    `${latest.requestId} · ${formatUnits(latest.units)}`,
  );
  // 발행 완료 → 증권사 고객계좌부에 배정 수량을 올리고 예탁원 전자등록 결과를 기다린다.
  const rows = issuance.listing.book.allocation?.rows ?? [];
  issuance.record.registration = {
    status: "AWAITING",
    ledger: rows
      .filter((row) => BigInt(row.allocatedUnits) > BigInt(0))
      .map((row) => ({
        investorId: row.investorId,
        investorName: row.investorName,
        units: row.allocatedUnits,
      })),
    results: [],
    notifications: [],
  };
}

// ── SEC-025 전자등록·보유 반영 확인 ─────────────────────────

export function ledgerTotal(registration: Registration): string {
  return registration.ledger
    .reduce((sum, entry) => sum + BigInt(entry.units), BigInt(0))
    .toString();
}

/**
 * 예탁원 전자등록 총량과 고객계좌부 보유 합계를 대조한다.
 * 일치하면 보유 반영, 다르면 보류하고 담당자에게 알린다. 자동으로 정정하지 않는다.
 */
export function receiveDepositoryResult(
  applicationId: string,
  registeredUnits: string,
) {
  const issuance = mustGet(applicationId);
  const registration = issuance.record.registration;
  if (!registration)
    throw new IssuanceRuleError(
      "ISS-420",
      "발행이 완료된 뒤 전자등록 결과를 받을 수 있습니다.",
    );
  if (registration.status === "REFLECTED")
    throw new IssuanceRuleError("ISS-409", "이미 보유 반영이 끝났습니다.");
  if (!/^[0-9]+$/.test(registeredUnits))
    throw new IssuanceRuleError("ISS-400", "등록 수량이 올바르지 않습니다.");

  const now = new Date().toISOString();
  const ledgerUnits = ledgerTotal(registration);
  const issuedUnits = latestRequest(issuance.record)?.units ?? "0";
  const matched =
    registeredUnits === ledgerUnits && ledgerUnits === issuedUnits;
  registration.results.push({
    referenceNo: `KSD-${applicationId.slice(-4)}-${String(registration.results.length + 1).padStart(3, "0")}`,
    registeredUnits,
    receivedAt: now,
    matched,
  });

  if (matched) {
    registration.status = "REFLECTED";
    registration.reflectedAt = now;
    appendHistory(
      applicationId,
      MOCK_DEPOSITORY,
      "전자등록·보유 반영 완료",
      formatUnits(registeredUnits),
    );
    return;
  }

  registration.status = "ON_HOLD";
  const assignee = issuance.listing.offering.product.application.assignee;
  const message = `전자등록 수량 불일치로 보유 반영을 보류했습니다. 예탁원 ${formatUnits(registeredUnits)} / 고객계좌부 ${formatUnits(
    ledgerUnits,
  )} / 발행 ${formatUnits(issuedUnits)}`;
  registration.notifications.push({ at: now, to: assignee, message });
  appendHistory(
    applicationId,
    MOCK_DEPOSITORY,
    "보유 반영 보류 · 담당자 알림",
    `${assignee} · ${message}`,
  );
}
