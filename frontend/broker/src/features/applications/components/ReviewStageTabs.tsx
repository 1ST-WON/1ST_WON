import Link from "@/shared/ui/Link";
import { reviewHref, type ReviewQuery } from "../query";
import { REVIEW_STAGES, REVIEW_STAGE_LABELS, type ReviewStage } from "../stage";

export function ReviewStageTabs({
  counts,
  query,
}: {
  counts: Record<ReviewStage | "ALL", number>;
  query: ReviewQuery;
}) {
  const tabs: Array<{ key: ReviewStage | "ALL"; label: string }> = [
    { key: "ALL", label: "전체" },
    ...REVIEW_STAGES.map((stage) => ({
      key: stage,
      label: REVIEW_STAGE_LABELS[stage],
    })),
  ];

  return (
    <nav aria-label="단계별 보기" className="border-b border-line">
      <ul className="flex flex-wrap">
        {tabs.map((tab, index) => {
          const selected = (query.stage ?? "ALL") === tab.key;
          return (
            <li key={tab.key} className="flex items-stretch">
              {index > 0 && (
                <span aria-hidden="true" className="my-3 w-px bg-line" />
              )}
              <Link
                href={reviewHref(query, {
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
