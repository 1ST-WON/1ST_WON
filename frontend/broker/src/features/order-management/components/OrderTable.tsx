import Link from "@/shared/ui/Link";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { orderHref } from "../query";
import { filledUnitsOf, remainingUnitsOf, type OrderRow } from "../store";
import { SIDE_LABELS, type OrderQuery } from "../types";
import { OrderStatusText } from "./OrderStatusText";

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function OrderTable({
  items,
  totalCount,
  query,
  selectedId,
}: {
  items: OrderRow[];
  totalCount: number;
  query: OrderQuery;
  selectedId?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <section
      aria-label="주문 체결 목록"
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        주문 체결 목록
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          저장된 주문이 없습니다. 투자자가 MTS에서 주문하면 이곳에 나타납니다.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[1040px] text-small">
            <thead>
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  주문번호
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  종목코드
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  상품명
                </th>
                <th scope="col" className="px-2 py-3 text-center font-medium">
                  주문구분
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  주문수량
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  주문단가
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  체결수량
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  미체결수량
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  체결상태
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  주문시각
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ order, listingName, status }) => {
                const selected = order.id === selectedId;
                return (
                  <tr
                    key={order.id}
                    className={`relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                      <Link
                        href={`${orderHref(query, { id: order.id })}#detail`}
                        aria-current={selected ? "true" : undefined}
                        className="font-medium text-foreground before:absolute before:inset-0"
                      >
                        {order.id}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 tabular-nums">
                      {order.listingCode}
                    </td>
                    <td className="px-2 py-3.5 font-bold">{listingName}</td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-center">
                      {SIDE_LABELS[order.side]}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatUnits(order.units)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatWon(order.priceWon)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatUnits(filledUnitsOf(order).toString())}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatUnits(remainingUnitsOf(order).toString())}
                    </td>
                    <td className="px-4 py-3.5">
                      <OrderStatusText status={status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                      {formatKstDateTime(order.orderedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <nav
        aria-label="페이지 이동"
        className="flex items-center justify-center gap-1 pt-5"
      >
        <Link
          href={orderHref(query, { page: 1 })}
          aria-label="첫 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          «
        </Link>
        {pages.map((page) => (
          <Link
            key={page}
            href={orderHref(query, { page })}
            aria-current={page === query.page ? "page" : undefined}
            className={`${pagerButton} font-bold ${
              page === query.page
                ? "bg-accent text-white"
                : "text-foreground/80 hover:bg-brand-soft"
            }`}
          >
            {page}
          </Link>
        ))}
        <Link
          href={orderHref(query, { page: pageCount })}
          aria-label="마지막 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          »
        </Link>
      </nav>
    </section>
  );
}
