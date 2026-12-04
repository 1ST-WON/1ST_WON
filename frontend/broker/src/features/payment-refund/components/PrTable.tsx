import Link from "@/shared/ui/Link";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { prHref } from "../query";
import type { PrRow } from "../store";
import type { PrQuery } from "../types";
import { PrStatusText } from "./PrStatusText";

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function PrTable({
  items,
  totalCount,
  query,
  selectedNo,
}: {
  items: PrRow[];
  totalCount: number;
  query: PrQuery;
  selectedNo?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <section
      aria-label="납입·환불 대상 상품 목록"
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        납입·환불 대상 상품 목록
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          납입·환불 대상 상품이 없습니다. 배정이 확정된 상품이 이곳에
          나타납니다.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[1000px] text-small">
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
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  모집좌수
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  배정좌수
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  납입금액
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  환불금액
                </th>
                <th scope="col" className="px-6 py-3 text-left font-medium">
                  처리상태
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  배정확정일
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => {
                const { application, settings } = row.listing.offering.product;
                const selected = row.productNo === selectedNo;
                return (
                  <tr
                    key={row.productNo}
                    className={`relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                      <Link
                        href={`${prHref(query, { id: row.productNo })}#detail`}
                        aria-current={selected ? "true" : undefined}
                        className="font-medium text-foreground before:absolute before:inset-0"
                      >
                        {row.productNo}
                      </Link>
                    </td>
                    <td className="px-2 py-3.5">{application.company.name}</td>
                    <td className="px-2 py-3.5 font-bold">
                      {application.project.title}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatUnits(settings.terms?.units ?? "0")}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatUnits(row.allocation.issuedUnits)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatWon(row.totals.paymentWon)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatWon(row.totals.refundWon)}
                    </td>
                    <td className="px-6 py-3.5">
                      <PrStatusText status={row.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                      {row.allocation.confirmedAt
                        ? kstDateKey(row.allocation.confirmedAt)
                        : "-"}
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
          href={prHref(query, { page: 1 })}
          aria-label="첫 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          «
        </Link>
        {pages.map((page) => (
          <Link
            key={page}
            href={prHref(query, { page })}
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
          href={prHref(query, { page: pageCount })}
          aria-label="마지막 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          »
        </Link>
      </nav>
    </section>
  );
}
