import { isContractType } from "@/features/contracts/types";
import { isStage, type PublishQuery } from "./types";

export const PUBLISH_PAGE_SIZE = 5;

type RawSearchParams = Record<string, string | string[] | undefined>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parsePublishQuery(raw: RawSearchParams): {
  query: PublishQuery;
  selectedNo?: string;
} {
  const stage = single(raw.stage);
  const publish = single(raw.publish);
  const subscription = single(raw.sub);
  const type = single(raw.type);
  const from = single(raw.from);
  const to = single(raw.to);
  const page = Number.parseInt(single(raw.page) ?? "1", 10);
  return {
    query: {
      productNo: single(raw.no),
      title: single(raw.title),
      company: single(raw.company),
      stage: isStage(stage) ? stage : undefined,
      publish: isStage(publish) ? publish : undefined,
      subscription: isStage(subscription) ? subscription : undefined,
      type: isContractType(type) ? type : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
      size: PUBLISH_PAGE_SIZE,
    },
    selectedNo: single(raw.id),
  };
}

export function publishHref(
  query: PublishQuery,
  overrides: Partial<PublishQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.productNo) params.set("no", next.productNo);
  if (next.title) params.set("title", next.title);
  if (next.company) params.set("company", next.company);
  if (next.stage) params.set("stage", next.stage);
  if (next.publish) params.set("publish", next.publish);
  if (next.subscription) params.set("sub", next.subscription);
  if (next.type) params.set("type", next.type);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `/offerings?${search}` : "/offerings";
}
