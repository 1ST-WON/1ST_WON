import { isRequestStatus, type RequestQuery } from "./types";

export const REQUEST_PAGE_SIZE = 5;

type RawSearchParams = Record<string, string | string[] | undefined>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parseRequestQuery(raw: RawSearchParams): {
  query: RequestQuery;
  selectedId?: string;
} {
  const status = single(raw.status);
  const from = single(raw.from);
  const to = single(raw.to);
  const page = Number.parseInt(single(raw.page) ?? "1", 10);
  return {
    query: {
      title: single(raw.title),
      company: single(raw.company),
      requestNo: single(raw.no),
      status: isRequestStatus(status) ? status : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
      size: REQUEST_PAGE_SIZE,
    },
    selectedId: single(raw.id),
  };
}

export function requestsHref(
  query: RequestQuery,
  overrides: Partial<RequestQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.title) params.set("title", next.title);
  if (next.company) params.set("company", next.company);
  if (next.requestNo) params.set("no", next.requestNo);
  if (next.status) params.set("status", next.status);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `/issuance-requests?${search}` : "/issuance-requests";
}
