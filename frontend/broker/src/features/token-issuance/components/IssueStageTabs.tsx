import Link from "@/shared/ui/Link";
import { issueHref } from "../query";
import {
  ISSUE_STATUSES,
  ISSUE_STATUS_LABELS,
  type IssueQuery,
  type IssueStatus,
} from "../types";

export function IssueStageTabs({
  counts,
  query,
}: {
  counts: Record<IssueStatus | "ALL", number>;
  query: IssueQuery;
}) {
  const tabs: Array<{ key: IssueStatus | "ALL"; label: string }> = [
    { key: "ALL", label: "전체" },
    ...ISSUE_STATUSES.map((status) => ({
      key: status,
      label: ISSUE_STATUS_LABELS[status],
    })),
  ];

  return (
    <nav aria-label="발행 상태별 보기" className="border-b border-line">
      <ul className="flex flex-wrap">
        {tabs.map((tab, index) => {
          const selected = (query.status ?? "ALL") === tab.key;
          return (
            <li key={tab.key} className="flex items-stretch">
              {index > 0 && (
                <span aria-hidden="true" className="my-3 w-px bg-line" />
              )}
              <Link
                href={issueHref(query, {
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
                {selected ? (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-caption font-bold tabular-nums text-white">
                    {counts[tab.key]}
                  </span>
                ) : (
                  <span className="tabular-nums">{counts[tab.key]}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
