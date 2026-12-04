// 조달금 지급 저장소(Mock). 발행이 확정된 상품만 지급 대상이며, 실제 이체 연동은 지급 실행·완료 처리를 모의한다.
// 실제 연동 시 지급 실행(requestPayout)과 결과 수신(completePayout)을 은행 API 호출과 수신 처리로 바꾼다.
import { appendHistory, getApplication } from "@/features/applications/store";
import type { Application } from "@/features/applications/types";
import { getProduct } from "@/features/products/store";
import { getListing } from "@/features/subscriptions/store";
import { listConfirmedIssuances } from "@/features/token-issuance/store";
import { kstDateKey } from "@/shared/lib/datetime";
import { amountForUnits, formatWon, percentOfWon } from "@/shared/lib/money";
import {
  ISSUANCE_FEE_PERCENT,
  MEMO_MAX,
  PAY_STATUSES,
  type PayQuery,
  type PayStatus,
  type Payout,
} from "./types";

export class PayoutRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const globalStore = globalThis as typeof globalThis & {
  __payoutStore?: Map<string, Payout>;
};

function store(): Map<string, Payout> {
  globalStore.__payoutStore ??= new Map();
  const map = globalStore.__payoutStore;
  // 발행이 확정된 상품은 지급 준비 상태로 목록에 들어온다.
  for (const entry of listConfirmedIssuances()) {
    if (map.has(entry.applicationId)) continue;
    map.set(entry.applicationId, {
      applicationId: entry.applicationId,
      productNo: entry.productNo,
      status: "READY",
      issuanceConfirmedAt: entry.confirmedAt,
      units: entry.units,
      memo: "",
      history: [
        {
          at: entry.confirmedAt,
          actor: "시스템",
          action: "지급 준비",
          note: "토큰 발행 확정 · 지급 조건 확인",
        },
      ],
    });
  }
  return map;
}

/** 기업 자체부담금: 총사업비 중 이번 조달로 지급받는 돈을 뺀 나머지. 조달액이 총사업비를 넘으면 0원이다. */
export function selfFundedOf(projectCostWon: string, netWon: string): string {
  const value = BigInt(projectCostWon) - BigInt(netWon);
  return (value > BigInt(0) ? value : BigInt(0)).toString();
}

export interface PayoutRow {
  payout: Payout;
  application: Application;
  /** 확정 조달금액 = 최종 발행 좌수 × 발행단가 */
  totalWon: string;
  feeWon: string;
  /** 실지급 예정액 = 확정 조달금액 − 발행 주선 수수료 */
  netWon: string;
  /** 총사업비 */
  projectCostWon: string;
  /** 기업 자체부담금 = 총사업비 − 실지급 예정액(총사업비에서 조달금액을 빼고 발행 수수료를 더한 값과 같다) */
  selfFundedWon: string;
  allocationConfirmedAt?: string;
}

function toRow(payout: Payout): PayoutRow | null {
  const application = getApplication(payout.applicationId);
  const terms = getProduct(payout.applicationId)?.settings.terms;
  if (!application || !terms) return null;
  const totalWon = amountForUnits(payout.units, terms.unitPriceWon);
  const feeWon = percentOfWon(totalWon, ISSUANCE_FEE_PERCENT);
  return {
    payout,
    application,
    totalWon,
    feeWon,
    netWon: (BigInt(totalWon) - BigInt(feeWon)).toString(),
    projectCostWon: application.offer.projectCostWon,
    selfFundedWon: selfFundedOf(
      application.offer.projectCostWon,
      (BigInt(totalWon) - BigInt(feeWon)).toString(),
    ),
    allocationConfirmedAt: getListing(payout.applicationId)?.book.allocation
      ?.confirmedAt,
  };
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

function matches(row: PayoutRow, filter: PayQuery) {
  if (!includes(row.payout.productNo, filter.productNo)) return false;
  if (!includes(row.application.project.title, filter.title)) return false;
  if (!includes(row.application.company.name, filter.company)) return false;
  if (filter.status && row.payout.status !== filter.status) return false;
  if (filter.from || filter.to) {
    const date = row.payout.planDate;
    if (!date) return false;
    if (filter.from && date < filter.from) return false;
    if (filter.to && date > filter.to) return false;
  }
  return true;
}

function allRows(): PayoutRow[] {
  return [...store().values()]
    .map(toRow)
    .filter((row): row is PayoutRow => row !== null);
}

export function searchPayouts(query: PayQuery): {
  items: PayoutRow[];
  totalCount: number;
} {
  const filtered = allRows()
    .filter((row) => matches(row, query))
    .sort((a, b) => b.payout.productNo.localeCompare(a.payout.productNo));
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function getPayoutRow(productNo: string): PayoutRow | null {
  return allRows().find((row) => row.payout.productNo === productNo) ?? null;
}

export { PAY_STATUSES };

/** 기업 지급계좌. 시연용으로 사업자등록번호에서 만든 값이며 실제 계좌가 아니다. */
export function accountOf(application: Application): string {
  const digits = application.company.businessNumber
    .replaceAll("-", "")
    .padEnd(9, "0");
  return `우리은행 1002-${digits.slice(0, 3)}-${digits.slice(3, 9)} (${application.company.name})`;
}

function mustGet(productNo: string): Payout {
  const payout = [...store().values()].find(
    (item) => item.productNo === productNo,
  );
  if (!payout) {
    throw new PayoutRuleError(
      "PAY-404",
      "지급 대상 상품이 아닙니다. 토큰 발행이 확정된 상품만 지급할 수 있습니다.",
    );
  }
  return payout;
}

function assertStatus(payout: Payout, allowed: PayStatus[], action: string) {
  if (!allowed.includes(payout.status)) {
    throw new PayoutRuleError(
      "PAY-409",
      `현재 상태에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

function record(
  payout: Payout,
  actor: string,
  action: string,
  note?: string,
  at = new Date().toISOString(),
) {
  payout.history.push({ at, actor, action, note });
}

/** 지급계획 등록: 지급 예정일과 지급계좌를 정한다. 지급 실행 전에는 다시 등록해 고칠 수 있다. */
export function registerPlan(
  productNo: string,
  input: { planDate: string; memo: string },
  actor: string,
  nowIso: string,
) {
  const payout = mustGet(productNo);
  assertStatus(payout, ["READY", "PLANNED"], "지급계획을 등록");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.planDate) ||
    Number.isNaN(Date.parse(`${input.planDate}T00:00:00Z`))
  ) {
    throw new PayoutRuleError(
      "PAY-001",
      "지급 예정일을 올바르게 입력해 주세요.",
    );
  }
  if (input.planDate < kstDateKey(payout.issuanceConfirmedAt)) {
    throw new PayoutRuleError(
      "PAY-002",
      "지급 예정일은 발행 확정일 이후여야 합니다.",
    );
  }
  const memo = input.memo.trim();
  if (memo.length > MEMO_MAX)
    throw new PayoutRuleError(
      "PAY-003",
      `비고는 ${MEMO_MAX}자 이내로 입력해 주세요.`,
    );
  const row = toRow(payout);
  if (!row)
    throw new PayoutRuleError("PAY-404", "연결된 상품을 찾을 수 없습니다.");

  const replan = payout.status === "PLANNED";
  payout.planDate = input.planDate;
  payout.account = accountOf(row.application);
  payout.memo = memo;
  payout.plannedAt = nowIso;
  payout.status = "PLANNED";
  record(
    payout,
    actor,
    replan ? "지급계획 수정" : "지급계획 등록",
    `예정일 ${input.planDate} · 실지급 ${formatWon(row.netWon)} (조달금액 ${formatWon(row.totalWon)} − 수수료 ${formatWon(row.feeWon)})`,
    nowIso,
  );
  appendHistory(
    payout.applicationId,
    actor,
    "조달금 지급계획 등록",
    input.planDate,
  );
}

/** 지급 실행: 모의 이체를 요청한다. 같은 상품은 한 번만 요청할 수 있다. */
export function requestPayout(
  productNo: string,
  actor: string,
  nowIso: string,
) {
  const payout = mustGet(productNo);
  if (payout.transferId)
    throw new PayoutRuleError(
      "PAY-409",
      `이미 지급을 요청했습니다 (${payout.transferId}).`,
    );
  assertStatus(payout, ["PLANNED"], "지급을 실행");
  const row = toRow(payout);
  if (!row)
    throw new PayoutRuleError("PAY-404", "연결된 상품을 찾을 수 없습니다.");
  payout.transferId = `TRF-${kstDateKey(nowIso).replaceAll("-", "")}-${payout.productNo.slice(-4)}`;
  payout.requestedAt = nowIso;
  payout.status = "EXECUTING";
  record(
    payout,
    actor,
    "지급 실행",
    `${payout.transferId} · ${formatWon(row.netWon)} → ${payout.account ?? "-"}`,
    nowIso,
  );
  appendHistory(
    payout.applicationId,
    actor,
    "조달금 지급 실행",
    payout.transferId,
  );
}

/** 지급 완료: 이체 결과(모의)를 받아 지급을 마무리한다. */
export function completePayout(
  productNo: string,
  actor: string,
  nowIso: string,
) {
  const payout = mustGet(productNo);
  assertStatus(payout, ["EXECUTING"], "지급을 완료");
  payout.completedAt = nowIso;
  payout.status = "PAID";
  record(
    payout,
    actor,
    "지급 완료",
    `이체 결과 수신 · ${payout.transferId ?? "-"}`,
    nowIso,
  );
  appendHistory(
    payout.applicationId,
    actor,
    "조달금 지급 완료",
    payout.transferId,
  );
}
