// 원장 처리 실패·불일치 관리(Mock). 결제·권리이전과 권리 소멸에서 생긴 보류 건을 한곳에 모아 원 처리 결과를 확인한 뒤 재처리하거나 승인된 예외 보정을 남긴다.
// 처리 성공 단계는 다시 실행하지 않고, 결과가 불명확하면 원 처리 결과를 확인하기 전에는 새로 이전하지 않는다.
import { getApplication } from "@/features/applications/store";
import type { HistoryEntry } from "@/features/applications/types";
import {
  closureOf,
  listClosures,
  reconcileClosure,
} from "@/features/business-closure/store";
import { TABS_LEDGER } from "@/features/distribution/tabs";
import type { DistQuery } from "@/features/distribution/types";
import { listingByCode } from "@/features/listing-support/store";
import { shorten } from "@/features/token-issuance/chain";
import {
  allSettlementRows,
  commitSettlement,
  releaseHold,
} from "@/features/trade-settlement/store";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatUnits } from "@/shared/lib/money";

export class LedgerIssueError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export type IssueKind = "발행" | "이전" | "소멸";
export type IssueStatus = "OPEN" | "CHECKED" | "RESOLVED";

export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  OPEN: "미처리",
  CHECKED: "원 결과 확인",
  RESOLVED: "해결",
};

export interface IssueAttempt {
  at: string;
  by: string;
  success: boolean;
  note: string;
}

export interface Correction {
  at: string;
  by: string;
  basis: string;
}

export interface LedgerIssue {
  id: string;
  kind: IssueKind;
  listingCode: string;
  /** 업무 요청 ID: 체결 ID 또는 종목코드 */
  requestId: string;
  /** 오류 코드 */
  errorCode: string;
  reason: string;
  detectedAt: string;
  status: IssueStatus;
  /** 원 처리 결과 확인 */
  checked?: { at: string; by: string; rows: Array<[string, string]> };
  attempts: IssueAttempt[];
  corrections: Correction[];
  resolvedAt?: string;
  resolvedBy?: string;
  history: HistoryEntry[];
}

interface State {
  issues: Map<string, LedgerIssue>;
}

const globalStore = globalThis as typeof globalThis & {
  __ledgerIssueStoreV2?: State;
};

function state(): State {
  globalStore.__ledgerIssueStoreV2 ??= { issues: new Map() };
  sync();
  return globalStore.__ledgerIssueStoreV2;
}

function note(
  issue: LedgerIssue,
  actor: string,
  action: string,
  text: string | undefined,
  at: string,
) {
  issue.history.push({ at, actor, action, note: text });
}

/** 보류 중인 체결과 불일치로 남은 소멸을 이슈로 만들고, 원인이 풀린 이슈는 해결로 바꾼다. */
function sync() {
  const current = globalStore.__ledgerIssueStoreV2;
  if (!current) return;
  const failing = new Set<string>();

  // 같은 요청의 이슈가 이미 열려 있으면 그대로 두고, 해결된 뒤 다시 걸린 보류는 새 사례로 연다.
  const openOf = (requestId: string, kind: IssueKind) =>
    [...current.issues.values()].find(
      (item) =>
        item.requestId === requestId &&
        item.kind === kind &&
        item.status !== "RESOLVED",
    );
  const nextId = (base: string, requestId: string, kind: IssueKind) => {
    const count = [...current.issues.values()].filter(
      (item) => item.requestId === requestId && item.kind === kind,
    ).length;
    return count === 0 ? base : `${base}-${count + 1}`;
  };

  for (const row of allSettlementRows()) {
    if (row.status !== "ON_HOLD" || !row.settlement.hold) continue;
    const { hold } = row.settlement;
    const open = openOf(row.trade.id, "이전");
    if (open) {
      failing.add(open.id);
      continue;
    }
    const id = nextId(`LDG-${row.trade.id}`, row.trade.id, "이전");
    current.issues.set(id, {
      id,
      kind: "이전",
      listingCode: row.trade.listingCode,
      requestId: row.trade.id,
      errorCode: hold.code,
      reason: hold.reason,
      detectedAt: hold.at,
      status: "OPEN",
      attempts: [],
      corrections: [],
      history: [
        {
          at: hold.at,
          actor: "시스템",
          action: "처리 보류 감지",
          note: `${hold.code} · ${hold.reason}`,
        },
      ],
    });
    failing.add(id);
  }

  for (const closure of listClosures()) {
    if (closure.status !== "MISMATCH") continue;
    const open = openOf(closure.listingCode, "소멸");
    if (open) {
      failing.add(open.id);
      continue;
    }
    const id = nextId(
      `LDG-CLS-${closure.listingCode}`,
      closure.listingCode,
      "소멸",
    );
    const failedChecks =
      closure.recon?.checks
        .filter((check) => !check.ok)
        .map((check) => check.label)
        .join(", ") ?? "";
    const at = closure.recon?.at ?? closure.standbyAt;
    current.issues.set(id, {
      id,
      kind: "소멸",
      listingCode: closure.listingCode,
      requestId: closure.listingCode,
      errorCode: "CLS-MISMATCH",
      reason: `소멸 대사 불일치: ${failedChecks}`,
      detectedAt: at,
      status: "OPEN",
      attempts: [],
      corrections: [],
      history: [
        {
          at,
          actor: "시스템",
          action: "소멸 대사 불일치 감지",
          note: failedChecks,
        },
      ],
    });
    failing.add(id);
  }

  // 원인이 풀린 이슈는 자동으로 해결 처리한다(다른 화면에서 보류를 해제하거나 종료가 확정된 경우).
  const now = new Date().toISOString();
  for (const issue of current.issues.values()) {
    if (issue.status === "RESOLVED" || failing.has(issue.id)) continue;
    issue.status = "RESOLVED";
    issue.resolvedAt = now;
    issue.resolvedBy = "시스템";
    note(
      issue,
      "시스템",
      "정상화 확인",
      "원 처리가 정상 상태로 돌아왔습니다.",
      now,
    );
  }
}

// ── 조회 ───────────────────────────────────────────────────

export interface IssueRow {
  issue: LedgerIssue;
  listingName: string;
  companyName: string;
}

function toRow(issue: LedgerIssue): IssueRow {
  const listing = listingByCode(issue.listingCode);
  const application = listing
    ? getApplication(listing.applicationId)
    : undefined;
  return {
    issue,
    listingName: listing?.name ?? issue.listingCode,
    companyName: application?.company.name ?? "-",
  };
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type Filter = Pick<DistQuery, "title" | "company" | "from" | "to">;

function matches(row: IssueRow, filter: Filter) {
  if (
    !includes(row.listingName, filter.title) ||
    !includes(row.companyName, filter.company)
  )
    return false;
  const date = kstDateKey(row.issue.detectedAt);
  return (
    (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to)
  );
}

function allRows(): IssueRow[] {
  return [...state().issues.values()]
    .map(toRow)
    .sort((a, b) => b.issue.detectedAt.localeCompare(a.issue.detectedAt));
}

export function searchIssues(query: DistQuery): {
  items: IssueRow[];
  totalCount: number;
} {
  const tab = TABS_LEDGER.find((item) => item.key === query.tab);
  const filtered = allRows().filter(
    (row) =>
      matches(row, query) && (!tab || tab.statuses.includes(row.issue.status)),
  );
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countIssues(filter: Filter): Record<string, number> {
  const counts: Record<string, number> = { ALL: 0 };
  for (const tab of TABS_LEDGER) counts[tab.key] = 0;
  for (const row of allRows()) {
    if (!matches(row, filter)) continue;
    counts.ALL += 1;
    for (const tab of TABS_LEDGER)
      if (tab.statuses.includes(row.issue.status)) counts[tab.key] += 1;
  }
  return counts;
}

export function getIssueRow(id: string): IssueRow | null {
  return allRows().find((row) => row.issue.id === id) ?? null;
}

/** 이슈가 걸린 계좌·좌수(관련 잔고와 후속 처리가 제한되는 범위) */
export function impactOf(issue: LedgerIssue): Array<{
  accountNo: string;
  investorName: string;
  role: string;
  units: string;
}> {
  const row = allSettlementRows().find(
    (item) => item.trade.id === issue.requestId,
  );
  if (!row) return [];
  return [
    {
      accountNo: row.trade.sellOrder.accountNo,
      investorName: row.trade.sellOrder.investorName,
      role: "매도",
      units: row.trade.units,
    },
    {
      accountNo: row.trade.buyOrder.accountNo,
      investorName: row.trade.buyOrder.investorName,
      role: "매수",
      units: row.trade.units,
    },
  ];
}

/** 원장 트랜잭션 식별자(operationId, txHash) */
export function ledgerRefOf(issue: LedgerIssue): {
  operationId?: string;
  txHash?: string;
  blockNumber?: number;
} {
  if (issue.kind === "소멸") {
    const burn = closureOf(issue.listingCode)?.burn;
    return {
      operationId: burn?.operationId,
      txHash: burn?.txHash,
      blockNumber: burn?.blockNumber,
    };
  }
  const transfer = allSettlementRows().find(
    (item) => item.trade.id === issue.requestId,
  )?.settlement.transfer;
  return {
    operationId: transfer?.operationId,
    txHash: transfer?.txHash,
    blockNumber: transfer?.blockNumber,
  };
}

// ── 처리 ───────────────────────────────────────────────────

function mustIssue(id: string): LedgerIssue {
  const issue = state().issues.get(id);
  if (!issue)
    throw new LedgerIssueError("LDG-404", "처리 건을 찾을 수 없습니다.");
  return issue;
}

function assertStatus(
  issue: LedgerIssue,
  allowed: IssueStatus[],
  action: string,
) {
  if (!allowed.includes(issue.status)) {
    throw new LedgerIssueError(
      "LDG-409",
      `현재 상태에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

/** 원 처리 결과 확인: 온체인 확정 여부와 DB 반영 여부를 먼저 확인한다. 재처리와 보정은 이 확인 뒤에만 할 수 있다. */
export function checkOriginal(id: string, actor: string, nowIso: string) {
  const issue = mustIssue(id);
  assertStatus(issue, ["OPEN", "CHECKED"], "원 처리 결과를 확인");
  const rows: Array<[string, string]> = [];
  if (issue.kind === "이전") {
    const item = allSettlementRows().find(
      (row) => row.trade.id === issue.requestId,
    );
    const transfer = item?.settlement.transfer;
    rows.push([
      "온체인 이전",
      transfer ? `요청됨 · tx ${shorten(transfer.txHash)}` : "요청 기록 없음",
    ]);
    rows.push([
      "온체인 확정",
      transfer?.finalizedAt
        ? `finalized · 블록 #${transfer.blockNumber?.toLocaleString("ko-KR")}`
        : "확정 확인 전",
    ]);
    rows.push([
      "DB 반영",
      item?.status === "SETTLED" ? "반영 완료" : "미반영(전체 롤백, 예약 유지)",
    ]);
    rows.push([
      "재처리 방법",
      transfer?.finalizedAt
        ? "원장 재전송 없이 원화·계좌부·예약 DB 작업만 재처리"
        : "기존 요청 조회 후 권리이전 단계부터 다시 진행",
    ]);
  } else {
    const closure = closureOf(issue.listingCode);
    rows.push([
      "소멸 요청",
      closure?.burn
        ? `${closure.burn.operationId} · tx ${shorten(closure.burn.txHash)}`
        : "요청 기록 없음",
    ]);
    rows.push([
      "소멸 좌수",
      closure?.burn ? formatUnits(closure.burn.units) : "-",
    ]);
    rows.push([
      "대사 결과",
      closure?.recon?.checks
        .filter((check) => !check.ok)
        .map((check) => check.label)
        .join(", ") || "불일치 항목 없음",
    ]);
    rows.push(["재처리 방법", "소멸을 다시 보내지 않고 대사만 다시 실행"]);
  }
  issue.checked = { at: nowIso, by: actor, rows };
  issue.status = "CHECKED";
  note(
    issue,
    actor,
    "원 처리 결과 확인",
    rows.map(([label, value]) => `${label}: ${value}`).join(" · "),
    nowIso,
  );
}

function resolve(issue: LedgerIssue, actor: string, nowIso: string) {
  issue.status = "RESOLVED";
  issue.resolvedAt = nowIso;
  issue.resolvedBy = actor;
}

/** 재처리: 원 처리 결과를 확인한 건만 다시 시도한다. 이미 성공한 단계는 다시 실행하지 않는다. */
export function retryIssue(
  id: string,
  actor: string,
  nowIso: string,
): { held?: string } {
  const issue = mustIssue(id);
  assertStatus(issue, ["CHECKED"], "재처리");
  const attempt = (success: boolean, text: string) => {
    issue.attempts.push({ at: nowIso, by: actor, success, note: text });
    note(issue, actor, success ? "재처리 성공" : "재처리 실패", text, nowIso);
  };

  if (issue.kind === "소멸") {
    reconcileClosure(issue.listingCode, actor, nowIso);
    const closed = closureOf(issue.listingCode)?.status === "CLOSED";
    attempt(
      closed,
      closed
        ? "소멸 대사 재실행으로 일치 확인, 종료 확정"
        : "소멸 대사를 다시 실행했지만 여전히 불일치합니다.",
    );
    if (closed) resolve(issue, actor, nowIso);
    else issue.status = "OPEN";
    return closed ? {} : { held: "소멸 대사가 여전히 일치하지 않습니다." };
  }

  const item = allSettlementRows().find(
    (row) => row.trade.id === issue.requestId,
  );
  if (!item) throw new LedgerIssueError("LDG-404", "체결을 찾을 수 없습니다.");
  if (item.status === "SETTLED") {
    attempt(true, "이미 DB에 반영되어 있어 다시 실행하지 않았습니다.");
    resolve(issue, actor, nowIso);
    return {};
  }
  releaseHold(item.trade.id, actor, nowIso);
  const after = allSettlementRows().find(
    (row) => row.trade.id === issue.requestId,
  );
  if (after?.settlement.transfer?.finalizedAt) {
    // 온체인이 확정된 건은 원장을 다시 보내지 않고 DB 작업만 재처리한다.
    const result = commitSettlement(item.trade.id, actor, nowIso);
    if (result.held) {
      attempt(false, `DB 재처리 실패: ${result.held}`);
      issue.status = "OPEN";
      return { held: result.held };
    }
    attempt(true, "원장 재전송 없이 원화·계좌부·예약 DB 반영 완료");
  } else {
    attempt(
      true,
      "보류를 풀었습니다. 기존 요청을 조회한 뒤 권리이전 단계부터 다시 진행합니다.",
    );
  }
  resolve(issue, actor, nowIso);
  return {};
}

/** 승인된 예외 보정: 담당자·근거·이력을 남기고 보류만 푼다. 잔고를 임의로 덮어쓰지 않는다. */
export function applyCorrection(
  id: string,
  basis: string,
  actor: string,
  nowIso: string,
) {
  const issue = mustIssue(id);
  assertStatus(issue, ["CHECKED"], "예외 보정을 적용");
  const text = basis.trim();
  if (text === "")
    throw new LedgerIssueError("LDG-001", "보정 근거를 입력해 주세요.");
  if (text.length > 500)
    throw new LedgerIssueError("LDG-001", "근거는 500자 이내로 입력해 주세요.");
  issue.corrections.push({ at: nowIso, by: actor, basis: text });
  note(issue, actor, "예외 보정 승인", text, nowIso);
  if (issue.kind === "이전") {
    const item = allSettlementRows().find(
      (row) => row.trade.id === issue.requestId,
    );
    if (item?.status === "ON_HOLD") releaseHold(item.trade.id, actor, nowIso);
  }
  resolve(issue, actor, nowIso);
}

export { allSettlementRows };
