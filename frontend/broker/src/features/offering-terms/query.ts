import { SECURITY_TYPE, isTermStatus, type TermsQuery } from "./types";

export const TERMS_PAGE_SIZE = 5;

type RawSearchParams = Record<string, string | string[] | undefined>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parseTermsQuery(raw: RawSearchParams): {
  query: TermsQuery;
  selectedNo?: string;
} {
  const status = single(raw.status);
  const type = single(raw.type);
  const from = single(raw.from);
  const to = single(raw.to);
  const page = Number.parseInt(single(raw.page) ?? "1", 10);
  return {
    query: {
      title: single(raw.title),
      company: single(raw.company),
      status: isTermStatus(status) ? status : undefined,
      type: type === SECURITY_TYPE ? SECURITY_TYPE : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
      size: TERMS_PAGE_SIZE,
    },
    selectedNo: single(raw.id),
  };
}

export function termsHref(
  query: TermsQuery,
  overrides: Partial<TermsQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.title) params.set("title", next.title);
  if (next.company) params.set("company", next.company);
  if (next.status) params.set("status", next.status);
  if (next.type) params.set("type", next.type);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `/products?${search}` : "/products";
}
