import Link from "@/shared/ui/Link";
import { statusHref } from "../query";
import {
  STAGES,
  STAGE_LABELS,
  type StatusQuery,
  type SubscriptionStage,
} from "../types";

export function StatusStageTabs({
  counts,
  query,
}: {
  counts: Record<SubscriptionStage | "ALL", number>;
  query: StatusQuery;
}) {
  const tabs: Array<{ key: SubscriptionStage | "ALL"; label: string }> = [
    { key: "ALL", label: "전체" },
    ...STAGES.map((stage) => ({ key: stage, label: STAGE_LABELS[stage] })),
  ];

  return (
    <nav aria-label="청약 상태별 보기" className="border-b border-line">
      <ul className="flex flex-wrap">
        {tabs.map((tab, index) => {
          const selected = (query.stage ?? "ALL") === tab.key;
          return (
            <li key={tab.key} className="flex items-stretch">
              {index > 0 && (
                <span aria-hidden="true" className="my-3 w-px bg-line" />
              )}
              <Link
                href={statusHref(query, {
                  stage: tab.key === "ALL" ? undefined : tab.key,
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
