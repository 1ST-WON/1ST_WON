// 사업 실적 심사·분배금 산정(SEC-059·060·030·031), 분배금 지급(SEC-028), 이익분배 정산 내역(SEC-029)이 함께 쓰는 저장소(Mock).
// 실제 연동 시 실적 제출(submitReport)과 지급 요청(receivePayoutRequest)은 기업 웹 API 수신으로, 이체(payItem)는 은행 이체 호출로 바꾼다.
import { getApplication } from "@/features/applications/store";
import type { Application } from "@/features/applications/types";
import {
  allListings,
  listingByApplication,
} from "@/features/listing-support/store";
import { TRADABLE_ACTION } from "@/features/listing-support/types";
import { holdersOf } from "@/features/trade-settlement/store";
import {
  getListing as getBook,
  SEED_EXACT_APPLICATION,
  SEED_SETTLED_APPLICATION,
} from "@/features/subscriptions/store";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatWon } from "@/shared/lib/money";
import { maskName } from "./mask";
import { TABS_PAYOUT, TABS_REPORT, TABS_SETTLEMENT, type TabDef } from "./tabs";
import {
  REASON_MAX,
  REPORT_STATUSES,
  SINGLE_PERIOD,
  TIMEZONE,
  type DistQuery,
  type DistributionRound,
  type PayItem,
  type PayoutRequest,
  type PerformanceReport,
  type ReportStatus,
  type RoundDisplay,
  type RoundItem,
} from "./types";

export class DistributionRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const REVIEWER = "김우리";
const ISSUER = "기업 웹";
const DIGITS = /^(0|[1-9][0-9]{0,17})$/;

interface State {
  reports: PerformanceReport[];
  rounds: DistributionRound[];
  payouts: Map<string, PayoutRequest>;
}

const globalStore = globalThis as typeof globalThis & {
  __distributionStoreV3?: State;
};

function state(): State {
  if (!globalStore.__distributionStoreV3) {
    globalStore.__distributionStoreV3 = {
      reports: [],
      rounds: [],
      payouts: new Map(),
    };
    seed();
  }
  return globalStore.__distributionStoreV3;
}

function record(
  history: Array<{ at: string; actor: string; action: string; note?: string }>,
  actor: string,
  action: string,
  note: string | undefined,
  at: string,
) {
  history.push({ at, actor, action, note });
}

// ── 사업 실적 ──────────────────────────────────────────────

export interface ReportRow {
  report: PerformanceReport;
  application: Application;
  listingName: string;
  netProfitWon: bigint;
  round?: DistributionRound;
  /** 이 사업의 이전 제출본(오래된 순) */
  versions: PerformanceReport[];
}

function netOf(report: PerformanceReport): bigint {
  return BigInt(report.revenueWon) - BigInt(report.costWon);
}

function latestReports(): PerformanceReport[] {
  const latest = new Map<string, PerformanceReport>();
  for (const report of state().reports) {
    const key = report.applicationId;
    const found = latest.get(key);
    if (!found || found.version < report.version) latest.set(key, report);
  }
  return [...latest.values()];
}

function reportRow(report: PerformanceReport): ReportRow | null {
  const application = getApplication(report.applicationId);
  const listing = listingByApplication(report.applicationId);
  if (!application || !listing) return null;
  const { reports, rounds } = state();
  return {
    report,
    application,
    listingName: listing.name,
    netProfitWon: netOf(report),
    round: rounds.find((round) => round.reportId === report.id),
    versions: reports
      .filter((item) => item.applicationId === report.applicationId)
      .sort((a, b) => a.version - b.version),
  };
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

function matchesText(
  row: { application: Application; listingName: string },
  filter: Pick<DistQuery, "title" | "company">,
) {
  return (
    includes(row.listingName, filter.title) &&
    includes(row.application.company.name, filter.company)
  );
}

function inRange(iso: string, filter: Pick<DistQuery, "from" | "to">) {
  const date = kstDateKey(iso);
  return (
    (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to)
  );
}

function reportRows(): ReportRow[] {
  return latestReports()
    .map(reportRow)
    .filter((row): row is ReportRow => row !== null)
    .sort((a, b) => b.report.submittedAt.localeCompare(a.report.submittedAt));
}

function tabMatch(
  tabs: TabDef[],
  key: string | undefined,
  value: string,
): boolean {
  const tab = tabs.find((item) => item.key === key);
  return !tab || tab.statuses.includes(value);
}

export function searchReports(query: DistQuery): {
  items: ReportRow[];
  totalCount: number;
} {
  const filtered = reportRows()
    .filter(
      (row) =>
        matchesText(row, query) && inRange(row.report.submittedAt, query),
    )
    .filter((row) => tabMatch(TABS_REPORT, query.tab, row.report.status));
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countReports(filter: DistQuery): Record<string, number> {
  const counts: Record<string, number> = { ALL: 0 };
  for (const tab of TABS_REPORT) counts[tab.key] = 0;
  for (const row of reportRows()) {
    if (!matchesText(row, filter) || !inRange(row.report.submittedAt, filter))
      continue;
    counts.ALL += 1;
    for (const tab of TABS_REPORT)
      if (tab.statuses.includes(row.report.status)) counts[tab.key] += 1;
  }
  return counts;
}

export function getReportRow(id: string): ReportRow | null {
  const found = state().reports.find((report) => report.id === id);
  return found ? reportRow(found) : null;
}

function nextReportId(): string {
  return `PRF-2026-${String(state().reports.length + 1).padStart(4, "0")}`;
}

/** 기업 웹의 사업 실적 제출 수신. 사업당 하나의 분배만 있어 반려된 경우에만 새 버전으로 다시 낼 수 있다. */
export function submitReport(
  input: {
    applicationId: string;
    revenueWon: string;
    costWon: string;
    summary: string;
    evidenceName: string;
  },
  nowIso: string,
): PerformanceReport {
  const listing = listingByApplication(input.applicationId);
  if (!listing)
    throw new DistributionRuleError(
      "DST-404",
      "거래 중인 증권이 있는 사업이 아닙니다.",
    );
  if (!DIGITS.test(input.revenueWon) || !DIGITS.test(input.costWon)) {
    throw new DistributionRuleError(
      "DST-002",
      "매출과 비용은 0 이상의 정수(원)로 입력해 주세요.",
    );
  }
  if (input.summary.trim() === "" || input.summary.length > 1000)
    throw new DistributionRuleError(
      "DST-003",
      "사업 진행 현황은 1~1000자로 입력해 주세요.",
    );
  const current = state();
  const same = current.reports.filter(
    (report) => report.applicationId === input.applicationId,
  );
  const latest = same.sort((a, b) => b.version - a.version)[0];
  if (latest && latest.status !== "REJECTED") {
    throw new DistributionRuleError(
      "DST-409",
      "이 사업의 실적이 이미 제출되었습니다. 반려된 경우에만 다시 제출할 수 있습니다.",
    );
  }
  const report: PerformanceReport = {
    id: nextReportId(),
    applicationId: input.applicationId,
    listingCode: listing.code,
    period: SINGLE_PERIOD,
    version: (latest?.version ?? 0) + 1,
    status: "SUBMITTED",
    revenueWon: input.revenueWon,
    costWon: input.costWon,
    summary: input.summary.trim(),
    evidenceName: input.evidenceName.trim() || "증빙 파일",
    submittedAt: nowIso,
    history: [],
  };
  record(
    report.history,
    ISSUER,
    latest ? "실적 재제출" : "실적 제출",
    `v${report.version} · 매출 ${formatWon(input.revenueWon)} · 비용 ${formatWon(input.costWon)}`,
    nowIso,
  );
  current.reports.push(report);
  return report;
}

function mustReport(id: string): PerformanceReport {
  const report = state().reports.find((item) => item.id === id);
  if (!report)
    throw new DistributionRuleError("DST-404", "사업 실적을 찾을 수 없습니다.");
  return report;
}

function assertReportStatus(
  report: PerformanceReport,
  allowed: ReportStatus[],
  action: string,
) {
  if (!allowed.includes(report.status)) {
    throw new DistributionRuleError(
      "DST-409",
      `현재 상태에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

export function approveReport(id: string, actor: string, nowIso: string) {
  const report = mustReport(id);
  assertReportStatus(report, ["SUBMITTED"], "실적보고를 승인");
  report.status = "APPROVED";
  report.decidedAt = nowIso;
  report.decidedBy = actor;
  record(
    report.history,
    actor,
    "실적보고 승인",
    `순이익 ${formatWon(netOf(report).toString())}`,
    nowIso,
  );
}

export function rejectReport(
  id: string,
  reason: string,
  actor: string,
  nowIso: string,
) {
  const report = mustReport(id);
  assertReportStatus(report, ["SUBMITTED"], "실적보고를 반려");
  const text = reason.trim();
  if (text === "")
    throw new DistributionRuleError("DST-004", "반려 사유를 입력해 주세요.");
  if (text.length > REASON_MAX)
    throw new DistributionRuleError(
      "DST-004",
      `사유는 ${REASON_MAX}자 이내로 입력해 주세요.`,
    );
  report.status = "REJECTED";
  report.rejectReason = text;
  report.decidedAt = nowIso;
  report.decidedBy = actor;
  record(report.history, actor, "실적보고 반려", text, nowIso);
}

// ── 분배 회차 산정 ─────────────────────────────────────────

function mustRound(id: string): DistributionRound {
  const round = state().rounds.find((item) => item.id === id);
  if (!round)
    throw new DistributionRuleError("DST-404", "분배 회차를 찾을 수 없습니다.");
  return round;
}

function investorShareBpOf(applicationId: string): string {
  return getBook(applicationId)?.book.allocation?.investorShareBp ?? "4000";
}

/**
 * 계좌별 분배금 = 재원 × 투자자 이익배분율 × 보유 좌수 ÷ 전체 대상 좌수(원 단위 내림).
 * 아직 확정되지 않은 거래는 이전 전 확정 잔고 기준이고, 이후 확정되어도 이 회차의 권리자·좌수는 바뀌지 않는다.
 */
export function createRound(
  input: { reportId: string; recordAt: string; distributableAmount: string },
  actor: string,
  nowIso: string,
): DistributionRound {
  const report = mustReport(input.reportId);
  assertReportStatus(report, ["APPROVED"], "분배금을 산정");
  if (Number.isNaN(Date.parse(input.recordAt)))
    throw new DistributionRuleError(
      "DST-001",
      "기준 시각을 올바르게 입력해 주세요.",
    );
  if (!DIGITS.test(input.distributableAmount))
    throw new DistributionRuleError(
      "DST-002",
      "분배 재원은 0 이상의 정수(원)로 입력해 주세요.",
    );
  const current = state();
  if (current.rounds.some((round) => round.reportId === report.id)) {
    throw new DistributionRuleError(
      "DST-409",
      "이 실적으로 이미 분배 회차를 확정했습니다.",
    );
  }
  if (
    current.rounds.some((round) => round.applicationId === report.applicationId)
  ) {
    throw new DistributionRuleError(
      "DST-409",
      "이 사업의 분배금은 이미 산정되었습니다. 사업당 1회만 산정할 수 있습니다.",
    );
  }
  const snapshot = holdersOf(report.listingCode).filter(
    (holder) => holder.units > BigInt(0),
  );
  const totalUnits = snapshot.reduce(
    (sum, holder) => sum + holder.units,
    BigInt(0),
  );
  if (totalUnits === BigInt(0))
    throw new DistributionRuleError(
      "DST-422",
      "기준 시각에 권리를 가진 권리자가 없습니다.",
    );

  const net = netOf(report);
  const funds = BigInt(input.distributableAmount);
  const shareBp = BigInt(investorShareBpOf(report.applicationId));
  const items: RoundItem[] = snapshot
    .map((holder) => ({
      accountNo: holder.accountNo,
      investorName: holder.investorName,
      units: holder.units.toString(),
      amountWon: (
        (funds * shareBp * holder.units) /
        (BigInt(10_000) * totalUnits)
      ).toString(),
    }))
    .sort((a, b) => a.accountNo.localeCompare(b.accountNo));
  const investorTotal = items.reduce(
    (sum, item) => sum + BigInt(item.amountWon),
    BigInt(0),
  );
  const round: DistributionRound = {
    id: `DST-2026-${String(current.rounds.length + 1).padStart(4, "0")}`,
    applicationId: report.applicationId,
    listingCode: report.listingCode,
    period: report.period,
    reportId: report.id,
    baseDate: kstDateKey(input.recordAt),
    baseAt: input.recordAt,
    timezone: TIMEZONE,
    netProfitWon: net.toString(),
    fundsWon: funds.toString(),
    investorShareBp: shareBp.toString(),
    totalUnits: totalUnits.toString(),
    items,
    investorTotalWon: investorTotal.toString(),
    companyWon: (funds - investorTotal).toString(),
    status: investorTotal === BigInt(0) ? "COMPLETED" : "CALCULATED",
    version: 1,
    calculatedAt: nowIso,
    calculatedBy: actor,
    history: [],
  };
  current.rounds.push(round);
  record(
    report.history,
    actor,
    "분배금 산정",
    `${round.id} · 기준일 ${round.baseDate} · 대상 ${items.length}명`,
    nowIso,
  );
  return round;
}

// ── 지급 ───────────────────────────────────────────────────

export interface RoundRow {
  round: DistributionRound;
  application: Application;
  listingName: string;
  payout?: PayoutRequest;
  display: RoundDisplay;
  /** 지급 대상(분배금 > 0) 인원 */
  payeeCount: number;
  paidWon: bigint;
  unpaidWon: bigint;
}

export function displayOf(
  round: DistributionRound,
  payout?: PayoutRequest,
): RoundDisplay {
  if (round.status === "CALCULATED") return "CALCULATED";
  if (round.status === "ON_HOLD") return "ON_HOLD";
  if (round.status === "COMPLETED")
    return round.investorTotalWon === "0" ? "NO_PAYOUT" : "COMPLETED";
  return payout ? "REQUEST_RECEIVED" : "AWAITING_REQUEST";
}

function roundRow(round: DistributionRound): RoundRow | null {
  const application = getApplication(round.applicationId);
  const listing = listingByApplication(round.applicationId);
  if (!application || !listing) return null;
  const payout = state().payouts.get(round.id);
  const items = payout?.items ?? [];
  const paid = items
    .filter((item) => item.status === "PAID")
    .reduce((sum, item) => sum + BigInt(item.amountWon), BigInt(0));
  return {
    round,
    application,
    listingName: listing.name,
    payout,
    display: displayOf(round, payout),
    payeeCount: round.items.filter((item) => BigInt(item.amountWon) > BigInt(0))
      .length,
    paidWon: paid,
    unpaidWon: BigInt(round.investorTotalWon) - paid,
  };
}

function roundRows(): RoundRow[] {
  return state()
    .rounds.map(roundRow)
    .filter((row): row is RoundRow => row !== null)
    .sort(
      (a, b) =>
        b.round.calculatedAt.localeCompare(a.round.calculatedAt) ||
        b.round.id.localeCompare(a.round.id),
    );
}

/** 분배 확정일은 직원이 지급 금액을 확정한 날이다. 확정 전 회차는 날짜 조건에 걸리지 않는다. */
function confirmedInRange(
  row: RoundRow,
  filter: Pick<DistQuery, "from" | "to">,
) {
  if (!filter.from && !filter.to) return true;
  return row.round.confirmedAt ? inRange(row.round.confirmedAt, filter) : false;
}

/** 정산 내역 화면에는 투자자명을 가린 값만 내보낸다. */
function maskedRow(row: RoundRow): RoundRow {
  return {
    ...row,
    round: {
      ...row.round,
      items: row.round.items.map((item) => ({
        ...item,
        investorName: maskName(item.investorName),
      })),
    },
    payout: row.payout && {
      ...row.payout,
      items: row.payout.items.map((item) => ({
        ...item,
        investorName: maskName(item.investorName),
      })),
    },
  };
}

export function searchRounds(
  query: DistQuery,
  view: "payout" | "settlement",
): { items: RoundRow[]; totalCount: number } {
  const tabs = view === "payout" ? TABS_PAYOUT : TABS_SETTLEMENT;
  const filtered = roundRows()
    .filter((row) => matchesText(row, query) && confirmedInRange(row, query))
    .filter((row) => tabMatch(tabs, query.tab, row.round.status));
  const start = (query.page - 1) * query.size;
  const page = filtered.slice(start, start + query.size);
  return {
    items: view === "settlement" ? page.map(maskedRow) : page,
    totalCount: filtered.length,
  };
}

export function countRounds(
  filter: DistQuery,
  view: "payout" | "settlement",
): Record<string, number> {
  const tabs = view === "payout" ? TABS_PAYOUT : TABS_SETTLEMENT;
  const counts: Record<string, number> = { ALL: 0 };
  for (const tab of tabs) counts[tab.key] = 0;
  for (const row of roundRows()) {
    if (!matchesText(row, filter) || !confirmedInRange(row, filter)) continue;
    counts.ALL += 1;
    for (const tab of tabs)
      if (tab.statuses.includes(row.round.status)) counts[tab.key] += 1;
  }
  return counts;
}

export function getRoundRow(id: string): RoundRow | null {
  const found = state().rounds.find((round) => round.id === id);
  return found ? roundRow(found) : null;
}

/** 정산 내역: 투자자명을 가린 회차와 정합성 확인 결과 */
export interface SettlementRow extends RoundRow {
  checks?: PayCheck[];
}

/** 지급 요청이 접수된 회차만 계좌별 지급 결과와 검증 대상이 있다. */
export function reconcile(row: RoundRow): PayCheck[] | undefined {
  const { round, payout } = row;
  if (!payout) return undefined;
  const planned = BigInt(round.investorTotalWon);
  const paidSum = payout.items
    .filter((item) => item.status === "PAID")
    .reduce((sum, item) => sum + BigInt(item.amountWon), BigInt(0));
  return [
    {
      id: "paid",
      label: "계좌별 완료 합 = 완료 합계",
      ok: paidSum === row.paidWon,
      detail: `${formatWon(paidSum.toString())} = ${formatWon(row.paidWon.toString())}`,
    },
    {
      id: "total",
      label: "완료 + 미완료 = 확정 분배금",
      ok: row.paidWon + row.unpaidWon === planned,
      detail: `${formatWon(row.paidWon.toString())} + ${formatWon(row.unpaidWon.toString())} = ${formatWon(planned.toString())}`,
    },
    {
      id: "payees",
      label: "대상자 수 일치",
      ok: row.payeeCount === payout.items.length,
      detail: `지급 대상 ${row.payeeCount}명 / 지급 요청 ${payout.items.length}명`,
    },
  ];
}

export function getSettlementRow(id: string): SettlementRow | null {
  const found = getRoundRow(id);
  return found ? { ...maskedRow(found), checks: reconcile(found) } : null;
}

export const ROUND_CHANGED_MESSAGE =
  "회차 정보가 변경되었습니다. 최신 내용을 확인해 주세요.";

/** 지급 금액 확정: 화면이 본 version과 같을 때만 확정한다. 확정하면 version이 오른다. */
export function confirmRoundPayment(
  roundId: string,
  expectedVersion: number,
  actor: string,
  nowIso: string,
) {
  const round = mustRound(roundId);
  if (round.version !== expectedVersion)
    throw new DistributionRuleError("DST-409", ROUND_CHANGED_MESSAGE);
  if (round.status !== "CALCULATED")
    throw new DistributionRuleError(
      "DST-409",
      "산정 완료 상태의 회차만 지급 금액을 확정할 수 있습니다.",
    );
  round.status = "CONFIRMED";
  round.version += 1;
  round.confirmedAt = nowIso;
  round.confirmedBy = actor;
  record(
    round.history,
    actor,
    "지급 금액 확정",
    `투자자 지급 예정액 ${formatWon(round.investorTotalWon)}`,
    nowIso,
  );
}

/** 기업 웹의 분배금 지급 요청 수신. 같은 회차의 중복 요청은 새로 만들지 않고, 같은 내용이면 처음 요청을 돌려준다. */
export function receivePayoutRequest(
  roundId: string,
  fundedWon: string,
  nowIso: string,
): { request: PayoutRequest; replayed: boolean } {
  const round = mustRound(roundId);
  if (!DIGITS.test(fundedWon))
    throw new DistributionRuleError(
      "DST-002",
      "확인된 지급 재원은 0 이상의 정수(원)로 입력해 주세요.",
    );
  const existing = state().payouts.get(round.id);
  if (existing) {
    if (existing.fundedWon === fundedWon)
      return { request: existing, replayed: true };
    throw new DistributionRuleError(
      "DST-409",
      "같은 분배 회차의 지급 요청이 이미 접수되었습니다.",
    );
  }
  if (round.status !== "CONFIRMED")
    throw new DistributionRuleError(
      "DST-409",
      "지급 금액이 확정된 회차만 지급 요청을 받을 수 있습니다.",
    );
  const request: PayoutRequest = {
    roundId: round.id,
    payoutRequestId: `PRQ-${round.id.slice(4)}`,
    requestedAt: nowIso,
    requestedBy: ISSUER,
    fundedWon,
    // 분배금이 0원인 계좌는 현금 지급 대상에서 제외한다.
    items: round.items
      .filter((item) => BigInt(item.amountWon) > BigInt(0))
      .map((item): PayItem => ({
        accountNo: item.accountNo,
        investorName: item.investorName,
        amountWon: item.amountWon,
        status: "PENDING",
      })),
  };
  record(
    round.history,
    ISSUER,
    "지급 요청 접수",
    `확인된 지급 재원 ${formatWon(fundedWon)}`,
    nowIso,
  );
  state().payouts.set(round.id, request);
  return { request, replayed: false };
}

/** 지급 전 확인: 확정 분배금, 기준일 대상자, 지급 재원 */
export interface PayCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export function payChecks(row: RoundRow): PayCheck[] {
  const { round, payout } = row;
  const need = BigInt(round.investorTotalWon);
  const funded = BigInt(payout?.fundedWon ?? "0");
  return [
    {
      id: "confirmed",
      label: "확정 분배금",
      ok: true,
      detail: `${round.id} · 투자자 분배 합계 ${formatWon(round.investorTotalWon)}`,
    },
    {
      id: "payees",
      label: "기준일 대상자",
      ok: round.items.length > 0,
      detail: `권리자 ${round.items.length}명 · 지급 대상 ${row.payeeCount}명 (0원 계좌 제외)`,
    },
    {
      id: "funds",
      label: "지급 재원 확인",
      ok: Boolean(payout) && funded >= need,
      detail: payout
        ? `확인된 재원 ${formatWon(payout.fundedWon)} / 필요 ${formatWon(round.investorTotalWon)}`
        : "지급 요청이 아직 접수되지 않았습니다.",
    },
  ];
}

/** 지급 실행: 요청 ID와 지급 전 확인을 통과하면 모든 대상 계좌를 한 번에 모의 이체하고 회차를 완료한다. */
export function executePayout(
  roundId: string,
  payoutRequestId: string,
  actor: string,
  nowIso: string,
) {
  const row = getRoundRow(roundId);
  if (!row)
    throw new DistributionRuleError("DST-404", "분배 회차를 찾을 수 없습니다.");
  const { round, payout } = row;
  if (round.status === "COMPLETED")
    throw new DistributionRuleError("DST-409", "이미 완료된 분배 회차입니다.");
  if (round.status !== "CONFIRMED")
    throw new DistributionRuleError(
      "DST-409",
      "지급 금액이 확정된 회차만 지급할 수 있습니다.",
    );
  if (!payout)
    throw new DistributionRuleError(
      "DST-422",
      "지급 요청이 접수되지 않았습니다.",
    );
  if (payout.payoutRequestId !== payoutRequestId)
    throw new DistributionRuleError("DST-409", ROUND_CHANGED_MESSAGE);
  const unmet = payChecks(row).filter((check) => !check.ok);
  if (unmet.length > 0) {
    throw new DistributionRuleError(
      "DST-423",
      `지급 전 확인을 통과하지 못했습니다: ${unmet.map((check) => `${check.label}(${check.detail})`).join(" / ")}`,
    );
  }
  for (const item of payout.items) {
    item.status = "PAID";
    item.paidAt = nowIso;
    item.ref = `PAY-${roundId.slice(-4)}-${item.accountNo.slice(-4)}`;
  }
  payout.completedAt = nowIso;
  round.status = "COMPLETED";
  record(
    round.history,
    actor,
    "지급 완료",
    `${payout.items.length}명 · ${formatWon(round.investorTotalWon)}`,
    nowIso,
  );
}

// ── 다른 화면이 읽는 값 ────────────────────────────────────

/** 지급이 끝나지 않은 분배 회차(사업 종료 확인에 쓴다) */
export function incompleteRoundsOf(applicationId: string): DistributionRound[] {
  return roundRows()
    .filter(
      (row) =>
        row.round.applicationId === applicationId &&
        row.round.status !== "COMPLETED",
    )
    .map((row) => row.round);
}

/** 검토가 끝나지 않은 사업 실적 수 */
export function pendingReportsOf(applicationId: string): number {
  return latestReports().filter(
    (report) =>
      report.applicationId === applicationId &&
      (report.status === "SUBMITTED" || report.status === "REVIEWING"),
  ).length;
}

// ── 시연 데이터 ────────────────────────────────────────────
// 기업 웹이 낸 실적을 직원이 승인해 분배금을 산정한 모습과, 지급 요청까지 접수된 모습을 실제 처리 규칙대로 만든다.
function seed() {
  seedSettledApplication();
  seedAlbumApplication();
}

/** '하늘결' 미니앨범: 예상 매출 2.4억 − 비용 1.9억 = 순이익 5천만 원, 투자자 몫 40% = 2천만 원. 지급은 직원이 실행한다. */
function seedAlbumApplication() {
  const listing = allListings().find(
    (item) =>
      item.applicationId === SEED_EXACT_APPLICATION &&
      item.history.some((entry) => entry.action === TRADABLE_ACTION),
  );
  const tradingAt = listing?.history.find(
    (entry) => entry.action === TRADABLE_ACTION,
  )?.at;
  if (!listing || !tradingAt) return;
  const at = (hours: number) =>
    new Date(Date.parse(tradingAt) + hours * 3_600_000).toISOString();
  const report = submitReport(
    {
      applicationId: listing.applicationId,
      revenueWon: "240000000",
      costWon: "190000000",
      summary:
        "미니앨범 발매 후 음원·음반 판매와 공연·콘텐츠 수익 정산 결과(예상치 기준)",
      evidenceName: "사업_결산_증빙.pdf",
    },
    at(6),
  );
  approveReport(report.id, REVIEWER, at(6.2));
  const round = createRound(
    {
      reportId: report.id,
      recordAt: at(7),
      distributableAmount: (
        BigInt(report.revenueWon) - BigInt(report.costWon)
      ).toString(),
    },
    REVIEWER,
    at(7),
  );
  confirmRoundPayment(round.id, round.version, REVIEWER, at(7.05));
  receivePayoutRequest(round.id, round.investorTotalWon, at(7.1));
}

function seedSettledApplication() {
  const listing = allListings().find(
    (item) =>
      item.applicationId === SEED_SETTLED_APPLICATION &&
      item.history.some((entry) => entry.action === TRADABLE_ACTION),
  );
  const tradingAt = listing?.history.find(
    (entry) => entry.action === TRADABLE_ACTION,
  )?.at;
  if (!listing || !tradingAt) return;
  const appId = listing.applicationId;
  const at = (hours: number) =>
    new Date(Date.parse(tradingAt) + hours * 3_600_000).toISOString();

  // 첫 제출은 증빙 부족으로 반려, 재제출본(같은 분배의 새 버전)이 승인되어 이익 분배가 만들어졌다.
  const first = submitReport(
    {
      applicationId: appId,
      revenueWon: "30000000",
      costWon: "21000000",
      summary: "생산 라인 증설 완료, 대형 유통 2곳 입점 개시",
      evidenceName: "사업_결산_증빙.pdf",
    },
    at(6),
  );
  rejectReport(
    first.id,
    "비용 증빙(세금계산서) 일부가 누락되어 있습니다. 보완 후 다시 제출해 주세요.",
    REVIEWER,
    at(6.2),
  );
  const second = submitReport(
    {
      applicationId: appId,
      revenueWon: "30000000",
      costWon: "20000000",
      summary: "생산 라인 증설 완료, 대형 유통 2곳 입점 개시 (비용 증빙 보완)",
      evidenceName: "사업_결산_증빙_보완.pdf",
    },
    at(6.4),
  );
  approveReport(second.id, REVIEWER, at(6.6));
  createRound(
    {
      reportId: second.id,
      recordAt: at(7),
      distributableAmount: (
        BigInt(second.revenueWon) - BigInt(second.costWon)
      ).toString(),
    },
    REVIEWER,
    at(7),
  );
}

export { REPORT_STATUSES };

/** 사업별 분배 회차(발행인 정산 내역 API가 읽는다) */
export function roundRowsOfApplication(applicationId: string): RoundRow[] {
  return roundRows().filter((row) => row.round.applicationId === applicationId);
}
