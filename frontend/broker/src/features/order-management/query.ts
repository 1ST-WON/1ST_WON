import { isOrderStatus, isSide, type OrderQuery } from "./types";

export const ORDER_PAGE_SIZE = 5;

type RawSearchParams = Record<string, string | string[] | undefined>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parseOrderQuery(raw: RawSearchParams): {
  query: OrderQuery;
  selectedId?: string;
} {
  const side = single(raw.side);
  const status = single(raw.status);
  const from = single(raw.from);
  const to = single(raw.to);
  const page = Number.parseInt(single(raw.page) ?? "1", 10);
  return {
    query: {
      orderNo: single(raw.no),
      code: single(raw.code),
      title: single(raw.title),
      side: isSide(side) ? side : undefined,
      status: isOrderStatus(status) ? status : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
      size: ORDER_PAGE_SIZE,
    },
    selectedId: single(raw.id),
  };
}

export function orderHref(
  query: OrderQuery,
  overrides: Partial<OrderQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.orderNo) params.set("no", next.orderNo);
  if (next.code) params.set("code", next.code);
  if (next.title) params.set("title", next.title);
  if (next.side) params.set("side", next.side);
  if (next.status) params.set("status", next.status);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `/orders?${search}` : "/orders";
}
