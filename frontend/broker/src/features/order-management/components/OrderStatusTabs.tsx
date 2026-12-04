import Link from "@/shared/ui/Link";
import { orderHref } from "../query";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  type OrderQuery,
  type OrderStatus,
} from "../types";

export function OrderStatusTabs({
  counts,
  query,
}: {
  counts: Record<OrderStatus | "ALL", number>;
  query: OrderQuery;
}) {
  const tabs: Array<{ key: OrderStatus | "ALL"; label: string }> = [
    { key: "ALL", label: "전체" },
    ...ORDER_STATUSES.map((status) => ({
      key: status,
      label: ORDER_STATUS_LABELS[status],
    })),
  ];

  return (
    <nav aria-label="체결 상태별 보기" className="border-b border-line">
      <ul className="flex flex-wrap">
        {tabs.map((tab, index) => {
          const selected = (query.status ?? "ALL") === tab.key;
          return (
            <li key={tab.key} className="flex items-stretch">
              {index > 0 && (
                <span aria-hidden="true" className="my-3 w-px bg-line" />
              )}
              <Link
                href={orderHref(query, {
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
