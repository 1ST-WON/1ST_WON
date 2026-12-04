import { isExchange, isListingStatus, type ListingQuery } from "./types";

export const LISTING_PAGE_SIZE = 5;

type RawSearchParams = Record<string, string | string[] | undefined>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parseListingQuery(raw: RawSearchParams): {
  query: ListingQuery;
  selectedCode?: string;
} {
  const status = single(raw.status);
  const exchange = single(raw.exchange);
  const from = single(raw.from);
  const to = single(raw.to);
  const page = Number.parseInt(single(raw.page) ?? "1", 10);
  return {
    query: {
      code: single(raw.code),
      name: single(raw.name),
      company: single(raw.company),
      status: isListingStatus(status) ? status : undefined,
      exchange: isExchange(exchange) ? exchange : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
      size: LISTING_PAGE_SIZE,
    },
    selectedCode: single(raw.id),
  };
}

export function listingHref(
  query: ListingQuery,
  overrides: Partial<ListingQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.code) params.set("code", next.code);
  if (next.name) params.set("name", next.name);
  if (next.company) params.set("company", next.company);
  if (next.status) params.set("status", next.status);
  if (next.exchange) params.set("exchange", next.exchange);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `/listings?${search}` : "/listings";
}
