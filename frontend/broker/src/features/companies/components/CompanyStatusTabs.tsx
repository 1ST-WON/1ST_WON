import Link from "@/shared/ui/Link";
import { companiesHref } from "../query";
import type { CompanyListQuery, CompanyStatus } from "../types";

// 보완 요청 건은 "전체"와 상태 필터에서 확인한다.
const TABS: Array<{ key: CompanyStatus | "ALL"; label: string }> = [
  { key: "ALL", label: "전체" },
  { key: "PENDING", label: "등록 대기" },
  { key: "REVIEWING", label: "검토 중" },
  { key: "APPROVED", label: "승인 완료" },
  { key: "REJECTED", label: "반려" },
];

export function CompanyStatusTabs({
  counts,
  query,
}: {
  counts: Record<CompanyStatus | "ALL", number>;
  query: CompanyListQuery;
}) {
  return (
    <nav aria-label="상태별 보기" className="border-b border-line">
      <ul className="flex flex-wrap">
        {TABS.map((tab, index) => {
          const selected = (query.status ?? "ALL") === tab.key;
          return (
            <li key={tab.key} className="flex items-stretch">
              {index > 0 && (
                <span aria-hidden="true" className="my-3 w-px bg-line" />
              )}
              <Link
                href={companiesHref(query, {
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
