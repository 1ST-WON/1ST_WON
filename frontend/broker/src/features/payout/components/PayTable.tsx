import Link from "@/shared/ui/Link";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatWon } from "@/shared/lib/money";
import { payHref } from "../query";
import type { PayoutRow } from "../store";
import type { PayQuery } from "../types";
import { PayStatusText } from "./PayStatusText";

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function PayTable({
  items,
  totalCount,
  query,
  selectedNo,
}: {
  items: PayoutRow[];
  totalCount: number;
  query: PayQuery;
  selectedNo?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <section
      aria-label="조달금 지급 대상 목록"
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        조달금 지급 대상 목록
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          지급 대상 상품이 없습니다. 토큰 발행이 확정된 상품이 이곳에
          나타납니다.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[900px] text-small">
            <thead>
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  상품번호
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  기업명
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  상품명
                </th>
                <th scope="col" className="px-2 py-3 text-center font-medium">
                  배정확정일
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  조달금액(모집금액)
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  지급예정일
                </th>
                <th scope="col" className="px-6 py-3 text-left font-medium">
                  지급상태
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => {
                const selected = row.payout.productNo === selectedNo;
                return (
                  <tr
                    key={row.payout.productNo}
                    className={`relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                      <Link
                        href={`${payHref(query, { id: row.payout.productNo })}#detail`}
                        aria-current={selected ? "true" : undefined}
                        className="font-medium text-foreground before:absolute before:inset-0"
                      >
                        {row.payout.productNo}
                      </Link>
                    </td>
                    <td className="px-2 py-3.5">
                      {row.application.company.name}
                    </td>
                    <td className="px-2 py-3.5 font-bold">
                      {row.application.project.title}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-center tabular-nums">
                      {row.allocationConfirmedAt
                        ? kstDateKey(row.allocationConfirmedAt)
                        : "-"}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatWon(row.totalWon)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                      {row.payout.planDate ?? "-"}
                    </td>
                    <td className="px-6 py-3.5">
                      <PayStatusText status={row.payout.status} />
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
          href={payHref(query, { page: 1 })}
          aria-label="첫 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          «
        </Link>
        {pages.map((page) => (
          <Link
            key={page}
            href={payHref(query, { page })}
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
          href={payHref(query, { page: pageCount })}
          aria-label="마지막 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          »
        </Link>
      </nav>
    </section>
  );
}
