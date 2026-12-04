import Link from "@/shared/ui/Link";
import type { PublicationPhase } from "@/features/offerings/types";
import { publishHref } from "../query";
import { STAGES, STAGE_TAB_LABELS, type PublishQuery } from "../types";

export function PublishStageTabs({
  counts,
  query,
}: {
  counts: Record<PublicationPhase | "ALL", number>;
  query: PublishQuery;
}) {
  const tabs: Array<{ key: PublicationPhase | "ALL"; label: string }> = [
    { key: "ALL", label: "전체" },
    ...STAGES.map((stage) => ({ key: stage, label: STAGE_TAB_LABELS[stage] })),
  ];

  return (
    <nav aria-label="공개 단계별 보기" className="border-b border-line">
      <ul className="flex flex-wrap">
        {tabs.map((tab, index) => {
          const selected = (query.stage ?? "ALL") === tab.key;
          return (
            <li key={tab.key} className="flex items-stretch">
              {index > 0 && (
                <span aria-hidden="true" className="my-3 w-px bg-line" />
              )}
              <Link
                href={publishHref(query, {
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
