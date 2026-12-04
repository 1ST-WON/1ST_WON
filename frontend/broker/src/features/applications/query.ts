import {
  isReviewStage,
  stageOf,
  PROJECT_CATEGORIES,
  type ReviewStage,
} from "./stage";
import { isApplicationStatus } from "./types";

export const REVIEW_PAGE_SIZE = 5;

type RawSearchParams = Record<string, string | string[] | undefined>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const DETAIL_TABS = [
  "info",
  "docs",
  "review",
  "valuation",
  "history",
] as const;
export type DetailTab = (typeof DETAIL_TABS)[number];

export interface ReviewQuery {
  title?: string;
  company?: string;
  category?: string;
  stage?: ReviewStage;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

export function parseReviewQuery(raw: RawSearchParams): {
  query: ReviewQuery;
  selectedId?: string;
  tab: DetailTab;
} {
  const stage = single(raw.stage);
  // 예전 링크의 ?status= 는 같은 단계로 바꿔 준다.
  const legacyStatus = single(raw.status);
  const category = single(raw.category);
  const from = single(raw.from);
  const to = single(raw.to);
  const tab = single(raw.tab);
  const page = Number.parseInt(single(raw.page) ?? "1", 10);

  return {
    query: {
      title: single(raw.title),
      company: single(raw.company),
      category: (PROJECT_CATEGORIES as readonly string[]).includes(
        category ?? "",
      )
        ? category
        : undefined,
      stage: isReviewStage(stage)
        ? stage
        : isApplicationStatus(legacyStatus)
          ? stageOf(legacyStatus)
          : undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
      size: REVIEW_PAGE_SIZE,
    },
    selectedId: single(raw.id),
    tab: (DETAIL_TABS as readonly string[]).includes(tab ?? "")
      ? (tab as DetailTab)
      : "info",
  };
}

export function reviewHref(
  query: ReviewQuery,
  overrides: Partial<ReviewQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.title) params.set("title", next.title);
  if (next.company) params.set("company", next.company);
  if (next.category) params.set("category", next.category);
  if (next.stage) params.set("stage", next.stage);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  const search = params.toString();
  return search ? `/applications?${search}` : "/applications";
}
