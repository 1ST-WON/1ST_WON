import { isContractStatus, isContractType, type ContractQuery } from "./types";

type RawSearchParams = Record<string, string | string[] | undefined>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parseContractQuery(raw: RawSearchParams): {
  query: ContractQuery;
  selectedId?: string;
} {
  const status = single(raw.status);
  const type = single(raw.type);
  const from = single(raw.from);
  const to = single(raw.to);
  return {
    query: {
      title: single(raw.title),
      company: single(raw.company),
      status: isContractStatus(status) ? status : undefined,
      type: isContractType(type) ? type : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
    },
    selectedId: single(raw.id),
  };
}

export function contractsHref(
  query: ContractQuery,
  overrides: Partial<ContractQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.title) params.set("title", next.title);
  if (next.company) params.set("company", next.company);
  if (next.status) params.set("status", next.status);
  if (next.type) params.set("type", next.type);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `/contracts?${search}` : "/contracts";
}
