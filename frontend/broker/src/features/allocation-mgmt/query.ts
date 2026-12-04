import { isAllocStatus, isSubscriptionState, type AllocQuery } from "./types";

export const ALLOC_PAGE_SIZE = 5;

type RawSearchParams = Record<string, string | string[] | undefined>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parseAllocQuery(raw: RawSearchParams): {
  query: AllocQuery;
  selectedNo?: string;
} {
  const subscription = single(raw.sub);
  const status = single(raw.status);
  const from = single(raw.from);
  const to = single(raw.to);
  const page = Number.parseInt(single(raw.page) ?? "1", 10);
  return {
    query: {
      productNo: single(raw.no),
      title: single(raw.title),
      company: single(raw.company),
      subscription: isSubscriptionState(subscription)
        ? subscription
        : undefined,
      status: isAllocStatus(status) ? status : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
      size: ALLOC_PAGE_SIZE,
    },
    selectedNo: single(raw.id),
  };
}

export function allocHref(
  query: AllocQuery,
  overrides: Partial<AllocQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.productNo) params.set("no", next.productNo);
  if (next.title) params.set("title", next.title);
  if (next.company) params.set("company", next.company);
  if (next.subscription) params.set("sub", next.subscription);
  if (next.status) params.set("status", next.status);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `/allocations?${search}` : "/allocations";
}
