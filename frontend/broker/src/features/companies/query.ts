import { isCompanyStatus, type CompanyListQuery } from "./types";

// 목록은 페이지 없이 스크롤로 보여 주므로 넉넉하게 한 번에 가져온다.
export const PAGE_SIZE = 500;

type RawSearchParams = Record<string, string | string[] | undefined>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parseCompanyQuery(raw: RawSearchParams): {
  query: CompanyListQuery;
  selectedId?: string;
} {
  const status = single(raw.status);
  const from = single(raw.from);
  const to = single(raw.to);
  const page = Number.parseInt(single(raw.page) ?? "1", 10);
  return {
    query: {
      name: single(raw.name),
      businessNumber: single(raw.bizNo),
      manager: single(raw.manager),
      status: isCompanyStatus(status) ? status : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
      size: PAGE_SIZE,
    },
    selectedId: single(raw.id),
  };
}

export function companiesHref(
  query: CompanyListQuery,
  overrides: Partial<CompanyListQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.name) params.set("name", next.name);
  if (next.businessNumber) params.set("bizNo", next.businessNumber);
  if (next.manager) params.set("manager", next.manager);
  if (next.status) params.set("status", next.status);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `/companies?${search}` : "/companies";
}
