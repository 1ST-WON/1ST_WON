// 사업 종료·권리 소멸 저장소(Mock). 종료 대기 → 소멸 실행 → 대사 → 종료 확정 순서로 진행한다.
// 실제 연동 시 소멸 실행(executeBurn)을 Sepolia ERC-3643 batchBurn 호출로, 대사(reconcileClosure)를 totalSupply·잔고 조회로 바꾼다.
import { getApplication } from "@/features/applications/store";
import type { Application } from "@/features/applications/types";
import type { HistoryEntry } from "@/features/applications/types";
import {
  pendingReportsOf,
  incompleteRoundsOf,
} from "@/features/distribution/store";
import {
  allListings,
  closeTrading,
  restrictTrading,
  listingByApplication,
} from "@/features/listing-support/store";
import {
  CLOSURE_CONFIRM_REASON,
  CLOSURE_REASON,
  type Listing,
} from "@/features/listing-support/types";
import {
  allOrders,
  cancelOpenOrdersForClosure,
  remainingUnitsOf,
} from "@/features/order-management/store";
import {
  buildManifest,
  expectedApprovalTxHash,
  ownerAddressOf,
  verifyApprovalTx,
} from "@/features/owner-approval/manifest";
import type { Manifest, OwnerApproval } from "@/features/owner-approval/types";
import {
  blockNumberOf,
  shorten,
  tokenAddressOf,
  txHashOf,
} from "@/features/token-issuance/chain";
import { issuanceOf } from "@/features/token-issuance/store";
import { applyBurn, burnedTotal } from "@/features/trade-settlement/balances";
import {
  allSettlementRows,
  holdersOf,
} from "@/features/trade-settlement/store";
import type { Check } from "@/features/trade-settlement/types";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatUnits } from "@/shared/lib/money";
import type { DistQuery } from "@/features/distribution/types";
import { TABS_CLOSURE } from "@/features/distribution/tabs";

export class ClosureRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export type ClosureStatus =
  "STANDBY" | "WAITING_APPROVAL" | "PROCESSING" | "MISMATCH" | "CLOSED";
export type ClosureStage = "ACTIVE" | ClosureStatus;

export const CLOSURE_STAGE_LABELS: Record<ClosureStage, string> = {
  ACTIVE: "운영 중",
  STANDBY: "종료 대기",
  WAITING_APPROVAL: "Owner 승인 대기",
  PROCESSING: "처리 중",
  MISMATCH: "불일치",
  CLOSED: "종료 확정",
};

export interface BurnRecord {
  operationId: string;
  txHash: string;
  blockNumber: number;
  requestedAt: string;
  requestedBy: string;
  /** 소멸 전 유효량 */
  supplyBefore: string;
  /** 소멸한 좌수 */
  units: string;
  entries: Array<{ accountNo: string; investorName: string; units: string }>;
}

export interface Closure {
  listingCode: string;
  applicationId: string;
  status: ClosureStatus;
  standbyAt: string;
  standbyBy: string;
  /** 종료 대기 진입 때 취소한 미체결 주문 */
  cancelledOrders: string[];
  /** 확정한 소각 명세의 해시(Owner가 승인하는 대상) */
  manifestHash?: string;
  ownerApproval?: OwnerApproval;
  burn?: BurnRecord;
  recon?: { at: string; by: string; checks: Check[]; matched: boolean };
  closedAt?: string;
  history: HistoryEntry[];
}

interface State {
  map: Map<string, Closure>;
}

const globalStore = globalThis as typeof globalThis & {
  __closureStoreV2?: State;
};

function state(): State {
  globalStore.__closureStoreV2 ??= { map: new Map() };
  return globalStore.__closureStoreV2;
}

function record(
  closure: Closure,
  actor: string,
  action: string,
  note: string | undefined,
  at: string,
) {
  closure.history.push({ at, actor, action, note });
}

// ── 조회 ───────────────────────────────────────────────────

export interface ClosureRow {
  listing: Listing;
  application: Application;
  closure?: Closure;
  stage: ClosureStage;
  /** 최초 발행량 */
  issued: string;
  /** 지금 유효한 권리 좌수 */
  effective: string;
}

function toRow(listing: Listing): ClosureRow | null {
  const application = getApplication(listing.applicationId);
  const issuance = issuanceOf(listing.applicationId);
  if (!application || !issuance) return null;
  const closure = state().map.get(listing.code);
  const burned = burnedTotal(listing.code);
  const row: ClosureRow = {
    listing,
    application,
    closure,
    stage: closure?.status ?? "ACTIVE",
    issued: issuance.units,
    effective: (BigInt(issuance.units) - burned).toString(),
  };
  // 막힌 사유(blockers)가 모두 풀리면 서버가 소각 명세를 만들고 Owner 승인을 기다린다(API SEC-034·035).
  if (
    closure?.status === "STANDBY" &&
    readinessChecks(row).every((check) => check.ok)
  ) {
    prepareBurnManifest(row, closure);
    row.stage = closure.status;
  }
  return row;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

function allRows(): ClosureRow[] {
  return allListings()
    .filter((listing) =>
      ["TRADABLE", "RESTRICTED", "CLOSED"].includes(listing.status),
    )
    .map(toRow)
    .filter((row): row is ClosureRow => row !== null)
    .sort((a, b) => b.listing.code.localeCompare(a.listing.code));
}

type Filter = Pick<DistQuery, "title" | "company" | "from" | "to">;

function matches(row: ClosureRow, filter: Filter) {
  if (
    !includes(row.listing.name, filter.title) ||
    !includes(row.application.company.name, filter.company)
  )
    return false;
  const date = kstDateKey(row.listing.registeredAt);
  return (
    (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to)
  );
}

export function searchClosures(query: DistQuery): {
  items: ClosureRow[];
  totalCount: number;
} {
  const tab = TABS_CLOSURE.find((item) => item.key === query.tab);
  const filtered = allRows().filter(
    (row) => matches(row, query) && (!tab || tab.statuses.includes(row.stage)),
  );
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countClosures(filter: Filter): Record<string, number> {
  const counts: Record<string, number> = { ALL: 0 };
  for (const tab of TABS_CLOSURE) counts[tab.key] = 0;
  for (const row of allRows()) {
    if (!matches(row, filter)) continue;
    counts.ALL += 1;
    for (const tab of TABS_CLOSURE)
      if (tab.statuses.includes(row.stage)) counts[tab.key] += 1;
  }
  return counts;
}

export function getClosureRow(code: string): ClosureRow | null {
  return allRows().find((row) => row.listing.code === code) ?? null;
}

/** 종료 확정 후에도 과거 기록을 볼 수 있도록 종료 사례를 돌려준다. */
export function closureOf(listingCode: string): Closure | undefined {
  return state().map.get(listingCode);
}

// ── 권리 소멸 가능 여부 ────────────────────────────────────

/**
 * 소멸 전 확인: 종료 대기 상태, 미체결 주문, 미확정 거래, 미완료 지급, 실적 검토 상태를 본다.
 * 미확정 거래나 미완료 지급이 있으면 권리 소멸을 실행하지 않는다.
 */
export function readinessChecks(row: ClosureRow): Check[] {
  const { listing } = row;
  const standby =
    listing.status === "CLOSED" ||
    (listing.status === "RESTRICTED" &&
      listing.restrictReason === CLOSURE_REASON);
  const openOrders = allOrders().filter(
    (order) =>
      order.listingCode === listing.code && remainingUnitsOf(order) > BigInt(0),
  );
  const unsettled = allSettlementRows().filter(
    (item) =>
      item.trade.listingCode === listing.code && item.status !== "SETTLED",
  );
  const unpaid = incompleteRoundsOf(listing.applicationId);
  const reports = pendingReportsOf(listing.applicationId);
  return [
    {
      id: "standby",
      label: "종목 상태: 종료 대기",
      ok: standby,
      detail: standby
        ? "신규 주문이 차단된 상태"
        : "종료 대기에 들어가야 소멸할 수 있습니다.",
    },
    {
      id: "orders",
      label: "미체결 주문 없음",
      ok: openOrders.length === 0,
      detail:
        openOrders.length === 0
          ? "남은 주문 잔량 없음"
          : `미체결 ${openOrders.length}건: ${openOrders.map((order) => order.id).join(", ")}`,
    },
    {
      id: "trades",
      label: "미확정 거래 없음",
      ok: unsettled.length === 0,
      detail:
        unsettled.length === 0
          ? "모든 체결의 결제·권리이전 확정"
          : `미확정 ${unsettled.length}건: ${unsettled.map((item) => item.trade.id).join(", ")}`,
    },
    {
      id: "payouts",
      label: "미완료 지급 없음",
      ok: unpaid.length === 0,
      detail:
        unpaid.length === 0
          ? "이익 분배 지급 완료"
          : `미완료 ${unpaid.length}건: ${unpaid.map((round) => round.id).join(", ")}`,
    },
    {
      id: "reports",
      label: "최종 정산 확인",
      ok: reports === 0,
      detail:
        reports === 0
          ? "검토 대기 중인 사업 실적 없음"
          : `검토가 끝나지 않은 사업 실적 ${reports}건`,
    },
  ];
}

// ── 처리 ───────────────────────────────────────────────────

/** 막힌 사유에 맞는 오류 코드: 미확정 거래 REDEEM-001, 미완료 지급 REDEEM-002, 그 밖은 COMMON-007. */
function blockerCodeOf(unmet: Check[]): string {
  if (unmet.some((check) => check.id === "trades")) return "REDEEM-001";
  if (unmet.some((check) => check.id === "payouts")) return "REDEEM-002";
  return "COMMON-007";
}

function mustRow(code: string): ClosureRow {
  const row = getClosureRow(code);
  if (!row)
    throw new ClosureRuleError("COMMON-004", "종목을 찾을 수 없습니다.");
  return row;
}

function mustClosure(code: string): Closure {
  const closure = state().map.get(code);
  if (!closure)
    throw new ClosureRuleError(
      "COMMON-007",
      "종료 대기에 들어간 종목이 아닙니다.",
    );
  return closure;
}

function assertStatus(
  closure: Closure,
  allowed: ClosureStatus[],
  action: string,
) {
  if (!allowed.includes(closure.status)) {
    throw new ClosureRuleError(
      "COMMON-005",
      `현재 상태에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

/** 종료 대기 진입: 종목 상태에 반영해 신규 주문을 막고, 미체결 주문을 취소해 예약을 푼다. 이미 체결된 건의 결제·권리이전은 계속 처리한다. */
export function enterStandby(code: string, actor: string, nowIso: string) {
  const row = mustRow(code);
  if (state().map.has(code))
    throw new ClosureRuleError(
      "COMMON-005",
      "이미 종료 절차가 시작되었습니다.",
    );
  if (row.listing.status !== "TRADABLE") {
    throw new ClosureRuleError(
      "COMMON-005",
      "거래 중인 종목만 종료 대기에 들어갈 수 있습니다.",
    );
  }
  restrictTrading(code, CLOSURE_REASON, actor, nowIso);
  const cancelled = cancelOpenOrdersForClosure(code, nowIso);
  const closure: Closure = {
    listingCode: code,
    applicationId: row.listing.applicationId,
    status: "STANDBY",
    standbyAt: nowIso,
    standbyBy: actor,
    cancelledOrders: cancelled,
    history: [],
  };
  record(
    closure,
    actor,
    "종료 대기 진입",
    `신규 주문 차단 · 미체결 주문 ${cancelled.length}건 취소(예약 해제)`,
    nowIso,
  );
  state().map.set(code, closure);
}

/** 소각 명세: 지금 권리를 가진 계좌별 좌수를 주소 오름차순으로 합산한 목록과 그 해시. */
export function burnManifestOf(code: string): Manifest {
  const row = mustRow(code);
  const issuance = issuanceOf(row.listing.applicationId);
  if (!issuance)
    throw new ClosureRuleError("COMMON-004", "발행 기록을 찾을 수 없습니다.");
  const burn = state().map.get(code)?.burn;
  return buildManifest({
    kind: "REDEMPTION",
    tokenAddress: tokenAddressOf(issuance.productNo),
    // 소멸을 실행한 뒤에는 보유가 0이므로, 승인받은 명세를 소멸 기록에서 복원한다.
    entries: (burn
      ? burn.entries
      : holdersOf(code)
          .filter((holder) => holder.units > BigInt(0))
          .map((holder) => ({
            accountNo: holder.accountNo,
            units: holder.units.toString(),
          }))
    ).map((entry) => ({ accountNo: entry.accountNo, units: entry.units })),
  });
}

export function burnOwnerAddress(code: string): string {
  const issuance = issuanceOf(mustRow(code).listing.applicationId);
  return ownerAddressOf(issuance?.productNo ?? code);
}

/** API SEC-034·035: 서버가 하는 일: 막힌 사유가 없으면 소각 명세와 해시를 만들고 Owner 승인 대기로 넘어간다. 직원이 누르는 단계가 아니다. */
function prepareBurnManifest(row: ClosureRow, closure: Closure) {
  // 명세를 만들면서 행을 다시 읽으므로, 같은 준비가 되풀이되지 않게 상태를 먼저 바꾼다.
  closure.status = "WAITING_APPROVAL";
  const manifest = burnManifestOf(row.listing.code);
  closure.manifestHash = manifest.hash;
  record(
    closure,
    "시스템",
    "소각 명세 생성",
    `${manifest.lines.length}개 주소 · ${formatUnits(manifest.total)} · 명세 ${shorten(manifest.hash)} · Owner 승인 대기`,
    new Date().toISOString(),
  );
}

/**
 * API SEC-036: Owner가 직접 서명해 보낸 승인 거래의 해시를 등록한다.
 * 서버는 Owner 개인키를 갖지 않는다. 거래를 확인하면 Operator 계정이 권리 소멸(batchBurn)을 실행한다.
 */
export function registerBurnApproval(
  code: string,
  txHash: string,
  actor: string,
  nowIso: string,
) {
  const closure = mustClosure(code);
  assertStatus(closure, ["WAITING_APPROVAL"], "Owner 승인을 등록");
  const manifest = burnManifestOf(code);
  if (manifest.hash !== closure.manifestHash) {
    throw new ClosureRuleError(
      "REDEEM-003",
      "확정한 소각 명세와 현재 보유 현황이 달라 승인 거래와 맞지 않습니다. 명세를 다시 확정해야 합니다.",
    );
  }
  const trimmed = txHash.trim();
  const duplicated = [...state().map.values()].some(
    (item) =>
      item.listingCode !== code &&
      item.ownerApproval?.txHash.toLowerCase() === trimmed.toLowerCase(),
  );
  if (duplicated)
    throw new ClosureRuleError(
      "REDEEM-003",
      "이미 다른 소각에 사용된 승인 거래입니다.",
    );
  const check = verifyApprovalTx(manifest, trimmed);
  if (!check.ok) {
    record(
      closure,
      actor,
      "Owner 승인 검증 실패",
      `${check.code} · tx ${shorten(trimmed)}`,
      nowIso,
    );
    throw new ClosureRuleError(check.code, check.message);
  }
  closure.ownerApproval = {
    txHash: trimmed,
    blockNumber: check.blockNumber,
    ownerAddress: burnOwnerAddress(code),
    submittedBy: actor,
    submittedAt: nowIso,
    verifiedAt: nowIso,
  };
  record(
    closure,
    actor,
    "Owner 승인 등록",
    `승인 tx ${shorten(trimmed)}`,
    nowIso,
  );
  record(
    closure,
    "시스템",
    "Owner 승인 확인",
    `블록 #${check.blockNumber.toLocaleString("ko-KR")} · 발신자·대상·명세 해시 일치`,
    nowIso,
  );
  executeBurn(code, actor, nowIso);
}

/** 개발 환경 시연용: 이 소각 명세를 승인한 것으로 통과되는 거래 해시 */
export function demoBurnApprovalTxHash(code: string): string {
  return expectedApprovalTxHash(burnManifestOf(code));
}

/** 권리 소멸 실행(Operator): Owner 승인이 확인된 뒤에만 실행하고, 같은 종목은 한 번만 소멸한다. */
function executeBurn(code: string, actor: string, nowIso: string) {
  const row = mustRow(code);
  const closure = mustClosure(code);
  if (closure.burn)
    throw new ClosureRuleError("COMMON-005", "이미 권리 소멸을 실행했습니다.");
  assertStatus(closure, ["WAITING_APPROVAL"], "권리를 소멸");
  if (!closure.ownerApproval)
    throw new ClosureRuleError(
      "REDEEM-003",
      "Owner 승인이 확인되지 않아 권리를 소멸할 수 없습니다.",
    );
  const unmet = readinessChecks(row).filter((check) => !check.ok);
  if (unmet.length > 0) {
    throw new ClosureRuleError(
      blockerCodeOf(unmet),
      `권리 소멸을 보류합니다. ${unmet.map((check) => `${check.label}(${check.detail})`).join(" / ")}`,
    );
  }
  const entries = holdersOf(code)
    .filter((holder) => holder.units > BigInt(0))
    .map((holder) => ({
      accountNo: holder.accountNo,
      investorName: holder.investorName,
      units: holder.units.toString(),
    }));
  const total = entries.reduce(
    (sum, entry) => sum + BigInt(entry.units),
    BigInt(0),
  );
  const operationId = `OP-${kstDateKey(nowIso).replaceAll("-", "")}-BURN${code.slice(-3)}`;
  const txHash = txHashOf(operationId);
  for (const entry of entries)
    applyBurn(code, entry.accountNo, BigInt(entry.units));
  closure.burn = {
    operationId,
    txHash,
    blockNumber: blockNumberOf(operationId),
    requestedAt: nowIso,
    requestedBy: actor,
    supplyBefore: row.effective,
    units: total.toString(),
    entries,
  };
  closure.status = "PROCESSING";
  record(
    closure,
    "시스템",
    "권리 소멸 실행",
    `batchBurn ${formatUnits(total.toString())} · ${entries.length}개 계좌 · tx ${shorten(txHash)}`,
    nowIso,
  );
}

/** 소멸 대사: 온체인 총발행량 0, 계좌부 잔고 0, 소멸 기록 일치를 모두 확인해야 종료를 확정한다. 틀리면 불일치로 남는다. */
export function reconcileClosure(code: string, actor: string, nowIso: string) {
  const row = mustRow(code);
  const closure = mustClosure(code);
  assertStatus(closure, ["PROCESSING", "MISMATCH"], "소멸 대사를 실행");
  const { burn } = closure;
  if (!burn)
    throw new ClosureRuleError("COMMON-007", "권리 소멸 기록이 없습니다.");
  const ledgerLeft = holdersOf(code).reduce(
    (sum, holder) => sum + holder.units,
    BigInt(0),
  );
  const entriesTotal = burn.entries.reduce(
    (sum, entry) => sum + BigInt(entry.units),
    BigInt(0),
  );
  const supplyAfter = BigInt(burn.supplyBefore) - BigInt(burn.units);
  const checks: Check[] = [
    {
      id: "supply",
      label: "온체인 totalSupply = 0",
      ok: supplyAfter === BigInt(0),
      detail: `소멸 전 ${formatUnits(burn.supplyBefore)} − 소멸 ${formatUnits(burn.units)} = ${formatUnits(supplyAfter.toString())}`,
    },
    {
      id: "ledger",
      label: "고객계좌부 잔고 합계 = 0",
      ok: ledgerLeft === BigInt(0),
      detail: `남은 잔고 ${formatUnits(ledgerLeft.toString())}`,
    },
    {
      id: "record",
      label: "소멸 기록 일치",
      ok:
        entriesTotal === BigInt(burn.units) &&
        BigInt(row.issued) === burnedTotal(code),
      detail: `계좌별 합 ${formatUnits(entriesTotal.toString())} / 소멸 ${formatUnits(burn.units)} / 누적 소멸 ${formatUnits(burnedTotal(code).toString())} (최초 발행 ${formatUnits(row.issued)})`,
    },
  ];
  const matched = checks.every((check) => check.ok);
  closure.recon = { at: nowIso, by: actor, checks, matched };
  if (matched) {
    closure.status = "CLOSED";
    closure.closedAt = nowIso;
    record(closure, actor, "종료 확정", "온체인·계좌부·소멸 기록 일치", nowIso);
    closeTrading(code, CLOSURE_CONFIRM_REASON, actor, nowIso);
  } else {
    closure.status = "MISMATCH";
    record(
      closure,
      actor,
      "소멸 대사 불일치",
      checks
        .filter((check) => !check.ok)
        .map((check) => check.label)
        .join(", "),
      nowIso,
    );
  }
}

/** 종료 사례 전체(권리 변동 이력과 원장 처리 관리가 읽는다) */
export function listClosures(): Closure[] {
  return [...state().map.values()];
}

export { listingByApplication };
