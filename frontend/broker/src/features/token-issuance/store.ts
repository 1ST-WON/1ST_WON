// 토큰 발행 저장소(Mock). 전자등록이 완료된 상품만 발행 대상이 된다.
// 실제 연동 시 온체인 호출·조회 부분(chain.ts)과 이 파일의 저장·조회 함수를 API 호출로 바꾼다.
import { appendHistory, getApplication } from "@/features/applications/store";
import type { Application } from "@/features/applications/types";
import { SEED_SETTLED_APPLICATION } from "@/features/subscriptions/store";
import {
  finalIssuedUnits,
  listRegistered,
} from "@/features/registrations/store";
import { checkRecipients } from "./eligibility";
import {
  buildManifest,
  expectedApprovalTxHash,
  ownerAddressOf,
  verifyApprovalTx,
} from "@/features/owner-approval/manifest";
import type { Manifest, OwnerApproval } from "@/features/owner-approval/types";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatUnits } from "@/shared/lib/money";
import {
  blockNumberOf,
  holdersFor,
  ledgerFor,
  ledgerTotal,
  shorten,
  tokenAddressOf,
  txHashOf,
} from "./chain";
import {
  ISSUE_STATUSES,
  MINT_METHOD,
  type IssueQuery,
  type IssueStatus,
  type LedgerEntry,
  type NextStep,
  type TokenIssuance,
} from "./types";

export class IssuanceRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const SYSTEM = "시스템";
const HOUR = 3_600_000;

const globalStore = globalThis as typeof globalThis & {
  __tokenIssuanceStoreV4?: Map<string, TokenIssuance>;
};

function operationIdOf(productNo: string, at: string): string {
  return `OP-${kstDateKey(at).replaceAll("-", "")}-${productNo.slice(-4)}`;
}

function assigneeOf(application: Application): string {
  return application.assignee;
}

function readyLog(
  registrationNo: string,
  units: string,
  holders: number,
  at: string,
): TokenIssuance["log"] {
  return [
    {
      at,
      actor: SYSTEM,
      action: "발행 준비",
      note: `전자등록 ${registrationNo} 승인 확인`,
    },
    {
      at,
      actor: SYSTEM,
      action: "고객계좌부 성립",
      note: `${holders.toLocaleString("ko-KR")}명 · ${formatUnits(units)}`,
    },
    {
      at,
      actor: SYSTEM,
      action: "투자자 검증(KYC/Claim)",
      note: "isVerified = true",
    },
  ];
}

function create(entry: {
  applicationId: string;
  productNo: string;
  registrationNo: string;
  decidedAt: string;
  units: string;
}): TokenIssuance | null {
  const application = getApplication(entry.applicationId);
  if (!application) return null;
  // 발행 수량은 모집 좌수가 아니라 배정 확정으로 정해진 최종 발행 수량이다.
  const holders = holdersFor(entry.units);
  const readyAt = entry.decidedAt;
  const issuance: TokenIssuance = {
    applicationId: entry.applicationId,
    productNo: entry.productNo,
    status: "READY",
    assignee: assigneeOf(application),
    registrationNo: entry.registrationNo,
    units: entry.units,
    holders,
    readyAt,
    log: readyLog(entry.registrationNo, entry.units, holders, readyAt),
  };
  if (entry.applicationId === SEED_SETTLED_APPLICATION) {
    // 시연 데이터: 온체인 발행·대사·발행 확정까지 끝난 상태로 시작한다(이후 거래지원·거래가 이어진다).
    const requestedAt = new Date(Date.parse(readyAt) + HOUR).toISOString();
    const finalizedAt = new Date(Date.parse(readyAt) + 2 * HOUR).toISOString();
    const operationId = operationIdOf(entry.productNo, requestedAt);
    const txHash = txHashOf(operationId);
    const blockNumber = blockNumberOf(operationId);
    const manifest = manifestOf(issuance);
    issuance.manifestHash = manifest.hash;
    issuance.ownerApproval = {
      txHash: expectedApprovalTxHash(manifest),
      blockNumber: blockNumberOf(`owner-approval:${manifest.hash}`),
      ownerAddress: ownerAddressOf(entry.productNo),
      submittedBy: issuance.assignee,
      submittedAt: requestedAt,
      verifiedAt: requestedAt,
    };
    issuance.status = "ISSUED";
    issuance.operationId = operationId;
    issuance.txHash = txHash;
    issuance.blockNumber = blockNumber;
    issuance.requestedAt = requestedAt;
    issuance.finalizedAt = finalizedAt;
    issuance.log.push(
      {
        at: requestedAt,
        actor: issuance.assignee,
        action: "Owner 승인 등록",
        note: `승인 tx ${shorten(issuance.ownerApproval.txHash)} · 명세 ${shorten(manifest.hash)}`,
      },
      {
        at: requestedAt,
        actor: issuance.assignee,
        action: "온체인 발행 요청",
        note: `${operationId} · ${MINT_METHOD} · tx ${shorten(txHash)}`,
      },
      {
        at: finalizedAt,
        actor: SYSTEM,
        action: "블록 확정(finalized)",
        note: `블록 #${blockNumber.toLocaleString("ko-KR")}`,
      },
      {
        at: finalizedAt,
        actor: SYSTEM,
        action: "발행 대사",
        note: `온체인 ↔ 고객계좌부 일치 (${formatUnits(entry.units)})`,
      },
    );
    const confirmedAt = new Date(Date.parse(readyAt) + 3 * HOUR).toISOString();
    issuance.status = "CONFIRMED";
    issuance.confirmedAt = confirmedAt;
    issuance.log.push({
      at: confirmedAt,
      actor: issuance.assignee,
      action: "발행 확정",
      note: `${formatUnits(entry.units)} · 전자등록 ${entry.registrationNo}`,
    });
  }
  return issuance;
}

function store(): Map<string, TokenIssuance> {
  globalStore.__tokenIssuanceStoreV4 ??= new Map();
  const map = globalStore.__tokenIssuanceStoreV4;
  // 전자등록이 완료된 상품은 발행 대상으로 목록에 들어온다.
  for (const entry of listRegistered()) {
    if (map.has(entry.applicationId)) continue;
    const issuance = create(entry);
    if (issuance) map.set(entry.applicationId, issuance);
  }
  return map;
}

export interface IssueRow {
  issuance: TokenIssuance;
  application: Application;
}

function toRow(issuance: TokenIssuance): IssueRow | null {
  const application = getApplication(issuance.applicationId);
  return application ? { issuance, application } : null;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type IssueFilter = Omit<IssueQuery, "status" | "page" | "size">;

function matches(row: IssueRow, filter: IssueFilter) {
  if (!includes(row.application.project.title, filter.title)) return false;
  if (!includes(row.application.company.name, filter.company)) return false;
  if (filter.from || filter.to) {
    const finalizedAt = row.issuance.finalizedAt;
    if (!finalizedAt) return false;
    const date = kstDateKey(finalizedAt);
    if (filter.from && date < filter.from) return false;
    if (filter.to && date > filter.to) return false;
  }
  return true;
}

function allRows(): IssueRow[] {
  return [...store().values()]
    .map(toRow)
    .filter((row): row is IssueRow => row !== null)
    .sort((a, b) => b.issuance.productNo.localeCompare(a.issuance.productNo));
}

export function searchIssuances(query: IssueQuery): {
  items: IssueRow[];
  totalCount: number;
} {
  const filtered = allRows()
    .filter((row) => matches(row, query))
    .filter((row) => !query.status || row.issuance.status === query.status);
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countIssuancesByStatus(
  filter: IssueFilter,
): Record<IssueStatus | "ALL", number> {
  const counts = Object.fromEntries(
    [...ISSUE_STATUSES, "ALL"].map((key) => [key, 0]),
  ) as Record<IssueStatus | "ALL", number>;
  for (const row of allRows()) {
    if (!matches(row, filter)) continue;
    counts[row.issuance.status] += 1;
    counts.ALL += 1;
  }
  return counts;
}

export function getIssueRow(productNo: string): IssueRow | null {
  return allRows().find((row) => row.issuance.productNo === productNo) ?? null;
}

export function ledgerOf(issuance: TokenIssuance): LedgerEntry[] {
  return ledgerFor(issuance.productNo, issuance.units, issuance.holders);
}

export interface Reconciliation {
  expected: string;
  onchain: string;
  ledger: string;
  matched: boolean;
}

/** 발행 대사: 예정 발행 좌수, 온체인 발행 수량, 고객계좌부 합계가 모두 같아야 일치다. */
export function reconcile(issuance: TokenIssuance): Reconciliation {
  const onchain = issuance.finalizedAt ? issuance.units : "0";
  const ledger = ledgerTotal(ledgerOf(issuance));
  return {
    expected: issuance.units,
    onchain,
    ledger,
    matched: onchain === issuance.units && ledger === issuance.units,
  };
}

/** 지금 눌러야 할 다음 단계. 발행 확정 이후에는 없다. */
export function nextStepOf(issuance: TokenIssuance): NextStep | null {
  if (issuance.status === "READY") return "manifest";
  if (issuance.status === "WAITING_APPROVAL") return "approval";
  if (issuance.status === "ISSUING") return "finalize";
  if (issuance.status === "ISSUED") return "confirm";
  return null;
}

function mustGet(productNo: string): TokenIssuance {
  const issuance = [...store().values()].find(
    (item) => item.productNo === productNo,
  );
  if (!issuance)
    throw new IssuanceRuleError(
      "COMMON-004",
      "발행 대상 상품이 아닙니다. 전자등록이 완료된 상품만 발행할 수 있습니다.",
    );
  return issuance;
}

function assertStatus(
  issuance: TokenIssuance,
  allowed: IssueStatus[],
  action: string,
) {
  if (!allowed.includes(issuance.status)) {
    throw new IssuanceRuleError(
      "COMMON-005",
      `현재 상태에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

function record(
  issuance: TokenIssuance,
  actor: string,
  action: string,
  note?: string,
  at = new Date().toISOString(),
) {
  issuance.log.push({ at, actor, action, note });
}

/** 발행 명세: 배정 확정된 계좌별 수량을 주소 오름차순으로 합산한 목록과 그 해시. */
export function manifestOf(issuance: TokenIssuance): Manifest {
  return buildManifest({
    kind: "ISSUANCE",
    tokenAddress: tokenAddressOf(issuance.productNo),
    entries: ledgerOf(issuance).map(({ accountNo, units }) => ({
      accountNo,
      units,
    })),
  });
}

/** API SEC-019: 발행 명세를 확정하고 Owner 승인을 기다린다. 수량·수신자 적격성은 이 시점에 확인한다. */
export function lockIssuanceManifest(
  productNo: string,
  actor: string,
  nowIso: string,
) {
  const issuance = mustGet(productNo);
  if (issuance.operationId)
    throw new IssuanceRuleError(
      "ISSUE-004",
      `이미 발행을 요청했습니다 (${issuance.operationId}).`,
    );
  assertStatus(issuance, ["READY"], "발행 명세를 확정");
  const finalUnits = finalIssuedUnits(issuance.applicationId);
  if (finalUnits !== issuance.units) {
    throw new IssuanceRuleError(
      "ISSUE-002",
      `발행 수량이 최종 발행 수량과 다릅니다. 발행 ${formatUnits(issuance.units)} / 최종 ${finalUnits ? formatUnits(finalUnits) : "미확정"}`,
    );
  }
  // 수신 계좌 전체의 적격성을 먼저 확인한다. 한 명이라도 적격하지 않으면 배치 전체를 발행하지 않는다(신규 발행 0좌).
  const failures = checkRecipients(
    ledgerOf(issuance).map((entry) => entry.accountNo),
  );
  if (failures.length > 0) {
    const detail = failures
      .map((item) => `${item.accountNo}(${item.reasons.join(", ")})`)
      .join(" / ");
    record(
      issuance,
      actor,
      "발행 거부",
      `수신자 ${failures.length}명 미적격 · 배치 전체 발행 0좌 · ${detail}`,
      nowIso,
    );
    throw new IssuanceRuleError(
      "IDENTITY-002",
      `수신 계좌 ${failures.length}개가 발행 조건을 충족하지 못해 배치 전체를 발행하지 않았습니다(신규 발행 0좌): ${detail}`,
    );
  }
  const manifest = manifestOf(issuance);
  issuance.manifestHash = manifest.hash;
  issuance.status = "WAITING_APPROVAL";
  record(
    issuance,
    SYSTEM,
    "수신자 적격성 확인",
    `${issuance.holders.toLocaleString("ko-KR")}개 계좌 · 계좌 상태·claim·isVerified 통과`,
    nowIso,
  );
  record(
    issuance,
    actor,
    "발행 명세 확정",
    `${manifest.lines.length}개 주소 · ${formatUnits(manifest.total)} · 명세 ${shorten(manifest.hash)}`,
    nowIso,
  );
  appendHistory(
    issuance.applicationId,
    actor,
    "발행 명세 확정",
    shorten(manifest.hash),
  );
}

/**
 * API SEC-021: Owner가 직접 서명해 보낸 승인 거래의 해시를 등록한다.
 * 서버는 Owner 개인키를 갖지 않는다. 거래를 확인하면 Operator 계정이 발행을 실행한다.
 */
export function registerIssuanceApproval(
  productNo: string,
  txHash: string,
  actor: string,
  nowIso: string,
) {
  const issuance = mustGet(productNo);
  assertStatus(issuance, ["WAITING_APPROVAL"], "Owner 승인을 등록");
  const manifest = manifestOf(issuance);
  if (manifest.hash !== issuance.manifestHash) {
    throw new IssuanceRuleError(
      "ISSUE-003",
      "확정한 발행 명세와 현재 명세의 해시가 다릅니다. 명세를 다시 확정해야 합니다.",
    );
  }
  const trimmed = txHash.trim();
  const duplicated = [...store().values()].some(
    (item) =>
      item.productNo !== productNo &&
      item.ownerApproval?.txHash.toLowerCase() === trimmed.toLowerCase(),
  );
  if (duplicated)
    throw new IssuanceRuleError(
      "ISSUE-005",
      "이미 다른 발행에 사용된 승인 거래입니다.",
    );
  const check = verifyApprovalTx(manifest, trimmed);
  if (!check.ok) {
    record(
      issuance,
      actor,
      "Owner 승인 검증 실패",
      `${check.code} · tx ${shorten(trimmed)}`,
      nowIso,
    );
    throw new IssuanceRuleError(check.code, check.message);
  }
  const approval: OwnerApproval = {
    txHash: trimmed,
    blockNumber: check.blockNumber,
    ownerAddress: ownerAddressOf(productNo),
    submittedBy: actor,
    submittedAt: nowIso,
    verifiedAt: nowIso,
  };
  issuance.ownerApproval = approval;
  record(
    issuance,
    actor,
    "Owner 승인 등록",
    `승인 tx ${shorten(trimmed)}`,
    nowIso,
  );
  record(
    issuance,
    SYSTEM,
    "Owner 승인 확인",
    `블록 #${approval.blockNumber.toLocaleString("ko-KR")} · 발신자·대상·명세 해시 일치`,
    nowIso,
  );
  // Operator 계정이 발행을 실행한다.
  const operationId = operationIdOf(productNo, nowIso);
  issuance.operationId = operationId;
  issuance.txHash = txHashOf(operationId);
  issuance.requestedAt = nowIso;
  issuance.status = "ISSUING";
  record(
    issuance,
    SYSTEM,
    "온체인 발행 요청",
    `${operationId} · ${MINT_METHOD} · tx ${shorten(issuance.txHash)}`,
    nowIso,
  );
  appendHistory(issuance.applicationId, actor, "토큰 발행 요청", operationId);
}

export function ownerAddressOfIssue(productNo: string): string {
  return ownerAddressOf(productNo);
}

/** 개발 환경 시연용: 이 발행 명세를 승인한 것으로 통과되는 거래 해시 */
export function demoApprovalTxHash(productNo: string): string {
  return expectedApprovalTxHash(manifestOf(mustGet(productNo)));
}

/**
 * 비동기 발행 작업의 실패를 기록한다. failureCode(BC-004~008)를 남기고 발행 완료로 넘기지 않는다.
 * 03_STATUS_CODE: FAILED는 실행되지 않았거나 실패가 확정(revert)된 경우만이다.
 * 결과 불명(BC-005)·대사 불일치(BC-008)·체인 성공 뒤 DB 실패(BC-007)는 ON_HOLD로 두고, 기존 작업을 조회한 뒤 재개한다.
 */
function failIssuance(
  issuance: TokenIssuance,
  code: string,
  detail: string,
  nowIso: string,
) {
  const hold = code === "BC-005" || code === "BC-007" || code === "BC-008";
  issuance.status = hold ? "ON_HOLD" : "FAILED";
  issuance.failure = { code, at: nowIso };
  issuance.finalizedAt = undefined;
  issuance.blockNumber = undefined;
  record(
    issuance,
    SYSTEM,
    hold ? "발행 보류" : "발행 처리 실패",
    `${code} · ${detail}`,
    nowIso,
  );
}

/** 개발 환경 시연용: 처리 중인 발행을 체인 실패(revert)로 만든다. 운영에서는 호출되지 않는다. */
export function simulateIssuanceFailure(productNo: string, nowIso: string) {
  const issuance = mustGet(productNo);
  assertStatus(issuance, ["ISSUING"], "처리 실패를 시연");
  failIssuance(issuance, "BC-004", "시연용 실패(트랜잭션 revert)", nowIso);
}

/**
 * 블록 확정(finalized)을 확인하고 대사한다. 수량이 어긋나면 발행 완료로 넘기지 않고 보류(ON_HOLD, BC-008)로 둔다.
 * 반환값이 있으면 처리 실패다(failureCode).
 */
export function finalizeIssuance(
  productNo: string,
  actor: string,
  nowIso: string,
): { failureCode: string; detail: string } | undefined {
  const issuance = mustGet(productNo);
  assertStatus(issuance, ["ISSUING"], "발행 증빙을 확인");
  if (!issuance.operationId)
    throw new IssuanceRuleError("COMMON-007", "발행 요청 기록이 없습니다.");
  issuance.blockNumber = blockNumberOf(issuance.operationId);
  issuance.finalizedAt = nowIso;
  const result = reconcile(issuance);
  if (!result.matched) {
    const detail = `예정 ${formatUnits(result.expected)} / 온체인 ${formatUnits(result.onchain)} / 고객계좌부 ${formatUnits(result.ledger)}`;
    failIssuance(issuance, "BC-008", detail, nowIso);
    appendHistory(issuance.applicationId, actor, "토큰 발행 보류", "BC-008");
    return { failureCode: "BC-008", detail };
  }
  issuance.status = "ISSUED";
  record(
    issuance,
    SYSTEM,
    "블록 확정(finalized)",
    `블록 #${issuance.blockNumber.toLocaleString("ko-KR")}`,
    nowIso,
  );
  record(
    issuance,
    SYSTEM,
    "발행 대사",
    `온체인 ↔ 고객계좌부 일치 (${formatUnits(issuance.units)})`,
    nowIso,
  );
  appendHistory(
    issuance.applicationId,
    actor,
    "토큰 발행 완료",
    `블록 #${issuance.blockNumber}`,
  );
}

/** 발행 확정: 대사가 일치한 발행만 확정한다. */
export function confirmIssuance(
  productNo: string,
  actor: string,
  nowIso: string,
) {
  const issuance = mustGet(productNo);
  assertStatus(issuance, ["ISSUED"], "발행을 확정");
  if (!reconcile(issuance).matched) {
    throw new IssuanceRuleError(
      "BC-008",
      "발행 대사가 일치해야 발행을 확정할 수 있습니다.",
    );
  }
  issuance.status = "CONFIRMED";
  issuance.confirmedAt = nowIso;
  record(
    issuance,
    actor,
    "발행 확정",
    `${formatUnits(issuance.units)} · 전자등록 ${issuance.registrationNo}`,
    nowIso,
  );
  appendHistory(
    issuance.applicationId,
    actor,
    "토큰 발행 확정",
    issuance.productNo,
  );
}

/** 발행이 확정된 상품. 조달금 지급 관리가 지급 대상으로 읽는다. */
export function listConfirmedIssuances(): Array<{
  applicationId: string;
  productNo: string;
  units: string;
  confirmedAt: string;
}> {
  return [...store().values()].flatMap((issuance) =>
    issuance.status === "CONFIRMED" && issuance.confirmedAt
      ? [
          {
            applicationId: issuance.applicationId,
            productNo: issuance.productNo,
            units: issuance.units,
            confirmedAt: issuance.confirmedAt,
          },
        ]
      : [],
  );
}

/** 상품의 토큰 발행 기록. 거래지원 단계가 발행·대사 완료 여부를 확인하는 데 쓴다. */
export function issuanceOf(applicationId: string): TokenIssuance | undefined {
  return store().get(applicationId);
}

/** 발행 대사가 끝난(발행 완료 이후) 상품. 거래지원 대상으로 읽는다. */
export function listReconciledIssuances(): TokenIssuance[] {
  return [...store().values()].filter(
    (issuance) =>
      (issuance.status === "ISSUED" || issuance.status === "CONFIRMED") &&
      reconcile(issuance).matched,
  );
}
