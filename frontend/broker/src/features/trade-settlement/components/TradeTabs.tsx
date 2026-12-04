import Link from "@/shared/ui/Link";
import { TABS, tradeHref, type Variant } from "../tabs";
import type { TradeQuery } from "../types";

export function TradeTabs({
  variant,
  counts,
  query,
}: {
  variant: Variant;
  counts: Record<string, number>;
  query: TradeQuery;
}) {
  const tabs = [{ key: "ALL", label: "전체" }, ...TABS[variant]];
  return (
    <nav aria-label="정산 상태별 보기" className="border-b border-line">
      <ul className="flex flex-wrap">
        {tabs.map((tab, index) => {
          const selected = (query.tab ?? "ALL") === tab.key;
          return (
            <li key={tab.key} className="flex items-stretch">
              {index > 0 && (
                <span aria-hidden="true" className="my-3 w-px bg-line" />
              )}
              <Link
                href={tradeHref(variant, query, {
                  tab: tab.key === "ALL" ? undefined : tab.key,
                  page: 1,
                })}
                aria-current={selected ? "page" : undefined}
                className={`-mb-px flex items-center gap-2 border-b-[3px] px-7 py-3 text-lead transition-colors ${
                  selected
                    ? "border-accent font-bold text-accent"
                    : "border-transparent font-medium text-foreground/75 hover:text-accent"
                }`}
              >
                {tab.label}
                <span className="tabular-nums">{counts[tab.key] ?? 0}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
