import {
  isSettlementStatus,
  type SettlementStatus,
  type TradeQuery,
} from "./types";

/** 같은 체결 정산 데이터를 두 화면이 서로 다른 관점의 탭으로 묶어 본다. */
export type Variant = "payment" | "transfer";

export interface TabDef {
  key: string;
  label: string;
  statuses: SettlementStatus[];
}

export const TABS: Record<Variant, TabDef[]> = {
  payment: [
    { key: "pending", label: "결제 대기", statuses: ["PENDING"] },
    { key: "ready", label: "결제 준비", statuses: ["READY"] },
    {
      key: "waiting",
      label: "확정 대기",
      statuses: ["TRANSFERRING", "FINALIZED"],
    },
    { key: "settled", label: "결제 완료", statuses: ["SETTLED"] },
    { key: "hold", label: "보류", statuses: ["ON_HOLD"] },
  ],
  transfer: [
    { key: "todo", label: "이전 대기", statuses: ["PENDING", "READY"] },
    { key: "moving", label: "이전 중", statuses: ["TRANSFERRING"] },
    { key: "finalized", label: "반영 대기", statuses: ["FINALIZED"] },
    { key: "settled", label: "반영 완료", statuses: ["SETTLED"] },
    { key: "hold", label: "보류", statuses: ["ON_HOLD"] },
  ],
};

export const PAGE_PATH: Record<Variant, string> = {
  payment: "/trade-payments",
  transfer: "/rights-transfers",
};

export const PAGE_SIZE = 5;

type RawSearchParams = Record<string, string | string[] | undefined>;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parseTradeQuery(
  variant: Variant,
  raw: RawSearchParams,
): { query: TradeQuery; selectedId?: string } {
  const tab = single(raw.tab);
  const from = single(raw.from);
  const to = single(raw.to);
  const page = Number.parseInt(single(raw.page) ?? "1", 10);
  return {
    query: {
      tradeId: single(raw.no),
      code: single(raw.code),
      title: single(raw.title),
      tab:
        tab && TABS[variant].some((item) => item.key === tab) ? tab : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
      size: PAGE_SIZE,
    },
    selectedId: single(raw.id),
  };
}

export function tradeHref(
  variant: Variant,
  query: TradeQuery,
  overrides: Partial<TradeQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.tradeId) params.set("no", next.tradeId);
  if (next.code) params.set("code", next.code);
  if (next.title) params.set("title", next.title);
  if (next.tab) params.set("tab", next.tab);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `${PAGE_PATH[variant]}?${search}` : PAGE_PATH[variant];
}

export { isSettlementStatus };
