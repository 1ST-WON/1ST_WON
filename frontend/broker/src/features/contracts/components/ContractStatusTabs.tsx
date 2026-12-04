import Link from "@/shared/ui/Link";
import { contractsHref } from "../query";
import {
  CONTRACT_STATUSES,
  CONTRACT_STATUS_LABELS,
  type ContractQuery,
  type ContractStatus,
} from "../types";

export function ContractStatusTabs({
  counts,
  query,
}: {
  counts: Record<ContractStatus | "ALL", number>;
  query: ContractQuery;
}) {
  const tabs: Array<{ key: ContractStatus | "ALL"; label: string }> = [
    { key: "ALL", label: "전체" },
    ...CONTRACT_STATUSES.map((status) => ({
      key: status,
      label: CONTRACT_STATUS_LABELS[status],
    })),
  ];

  return (
    <nav aria-label="계약 상태별 보기" className="border-b border-line">
      <ul className="flex flex-wrap">
        {tabs.map((tab, index) => {
          const selected = (query.status ?? "ALL") === tab.key;
          return (
            <li key={tab.key} className="flex items-stretch">
              {index > 0 && (
                <span aria-hidden="true" className="my-3 w-px bg-line" />
              )}
              <Link
                href={contractsHref(query, {
                  status: tab.key === "ALL" ? undefined : tab.key,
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
