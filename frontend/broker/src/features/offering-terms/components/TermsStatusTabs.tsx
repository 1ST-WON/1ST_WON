import Link from "@/shared/ui/Link";
import { termsHref } from "../query";
import {
  TERM_STATUSES,
  TERM_STATUS_LABELS,
  type TermStatus,
  type TermsQuery,
} from "../types";

export function TermsStatusTabs({
  counts,
  query,
}: {
  counts: Record<TermStatus | "ALL", number>;
  query: TermsQuery;
}) {
  const tabs: Array<{ key: TermStatus | "ALL"; label: string }> = [
    { key: "ALL", label: "전체" },
    ...TERM_STATUSES.map((status) => ({
      key: status,
      label: TERM_STATUS_LABELS[status],
    })),
  ];

  return (
    <nav aria-label="조건 상태별 보기" className="border-b border-line">
      <ul className="flex flex-wrap">
        {tabs.map((tab, index) => {
          const selected = (query.status ?? "ALL") === tab.key;
          return (
            <li key={tab.key} className="flex items-stretch">
              {index > 0 && (
                <span aria-hidden="true" className="my-3 w-px bg-line" />
              )}
              <Link
                href={termsHref(query, {
                  status: tab.key === "ALL" ? undefined : tab.key,
                  page: 1,
                })}
                aria-current={selected ? "page" : undefined}
                className={`-mb-px flex items-center gap-2 border-b-[3px] px-8 py-3 text-lead transition-colors ${
                  selected
                    ? "border-accent font-bold text-accent"
                    : "border-transparent font-medium text-foreground/75 hover:text-accent"
                }`}
              >
                {tab.label}
                <span className="tabular-nums">{counts[tab.key]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
