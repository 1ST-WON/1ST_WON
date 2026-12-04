import type { DistQuery } from "./types";

export interface TabDef {
  key: string;
  label: string;
  statuses: string[];
}

/** 사업 실적 확정(SEC-027) 상태 탭 */
export const TABS_REPORT: TabDef[] = [
  { key: "submitted", label: "제출", statuses: ["SUBMITTED"] },
  { key: "reviewing", label: "검토 중", statuses: ["REVIEWING"] },
  { key: "confirmed", label: "확정", statuses: ["CONFIRMED"] },
  { key: "rejected", label: "반려", statuses: ["REJECTED"] },
];

/** 분배금 지급(SEC-028) 상태 탭. 이익 분배 상태(명세 v9)로 나눈다. */
export const TABS_PAYOUT: TabDef[] = [
  { key: "confirmed", label: "분배 확정", statuses: ["CONFIRMED"] },
  { key: "pending", label: "지급 진행", statuses: ["PAYMENT_PENDING"] },
  { key: "paid", label: "지급 완료", statuses: ["PAID"] },
];

/** 이익분배 정산 내역(SEC-029) 탭 */
export const TABS_SETTLEMENT: TabDef[] = TABS_PAYOUT;

/** 사업 종료(SEC-030) 상태 탭 */
export const TABS_CLOSURE: TabDef[] = [
  { key: "active", label: "운영 중", statuses: ["ACTIVE"] },
  { key: "standby", label: "종료 대기", statuses: ["STANDBY"] },
  { key: "approval", label: "Owner 승인 대기", statuses: ["WAITING_APPROVAL"] },
  { key: "processing", label: "처리 중", statuses: ["PROCESSING"] },
  { key: "mismatch", label: "불일치", statuses: ["MISMATCH"] },
  { key: "closed", label: "종료 확정", statuses: ["CLOSED"] },
];

/** 발행증권(SEC-025) 생애주기 탭 */
export const TABS_SECURITIES: TabDef[] = [
  { key: "trading", label: "거래 중", statuses: ["TRADING"] },
  { key: "restricted", label: "거래 제한", statuses: ["RESTRICTED"] },
  { key: "standby", label: "종료 대기", statuses: ["STANDBY"] },
  { key: "closed", label: "종료", statuses: ["CLOSED"] },
];

/** 원장 처리 실패·불일치(SEC-031) 처리 상태 탭 */
export const TABS_LEDGER: TabDef[] = [
  { key: "open", label: "미처리", statuses: ["OPEN"] },
  { key: "checked", label: "원 결과 확인", statuses: ["CHECKED"] },
  { key: "resolved", label: "해결", statuses: ["RESOLVED"] },
];

export type DistView =
  "report" | "payout" | "settlement" | "closure" | "securities" | "ledger";

export const VIEW_PATH: Record<DistView, string> = {
  report: "/performances",
  payout: "/distribution-payouts",
  settlement: "/distribution-settlements",
  closure: "/closures",
  securities: "/securities",
  ledger: "/ledger-issues",
};

export const VIEW_TABS: Record<DistView, TabDef[]> = {
  report: TABS_REPORT,
  payout: TABS_PAYOUT,
  settlement: TABS_SETTLEMENT,
  closure: TABS_CLOSURE,
  securities: TABS_SECURITIES,
  ledger: TABS_LEDGER,
};

export const DIST_PAGE_SIZE = 5;

type RawSearchParams = Record<string, string | string[] | undefined>;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parseDistQuery(
  view: DistView,
  raw: RawSearchParams,
): { query: DistQuery; selectedId?: string } {
  const tab = single(raw.tab);
  const from = single(raw.from);
  const to = single(raw.to);
  const page = Number.parseInt(single(raw.page) ?? "1", 10);
  return {
    query: {
      title: single(raw.title),
      company: single(raw.company),
      tab:
        tab && VIEW_TABS[view].some((item) => item.key === tab)
          ? tab
          : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
      size: DIST_PAGE_SIZE,
    },
    selectedId: single(raw.id),
  };
}

export function distHref(
  view: DistView,
  query: DistQuery,
  overrides: Partial<DistQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.title) params.set("title", next.title);
  if (next.company) params.set("company", next.company);
  if (next.tab) params.set("tab", next.tab);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `${VIEW_PATH[view]}?${search}` : VIEW_PATH[view];
}
