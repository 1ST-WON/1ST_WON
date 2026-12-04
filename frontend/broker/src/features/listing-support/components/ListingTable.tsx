import Link from "@/shared/ui/Link";
import { kstDateKey } from "@/shared/lib/datetime";
import { listingHref } from "../query";
import { assetTypeOf, type ListingRow } from "../store";
import type { ListingQuery } from "../types";
import { ListingStatusText } from "./ListingStatusText";

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function ListingTable({
  items,
  totalCount,
  query,
  selectedCode,
}: {
  items: ListingRow[];
  totalCount: number;
  query: ListingQuery;
  selectedCode?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <section
      aria-label="종목 목록"
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        종목 목록
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          종목이 없습니다. 발행과 최초 권리 대사가 끝난 증권이 이곳에
          나타납니다.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[960px] table-fixed text-small">
            <colgroup>
              <col className="w-[12%]" />
              <col className="w-[25%]" />
              <col className="w-[13%]" />
              <col className="w-[14%]" />
              <col className="w-[11%]" />
              <col className="w-[14%]" />
              <col className="w-[11%]" />
            </colgroup>
            <thead>
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  종목코드
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  종목명
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  기업명
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  기초자산 유형
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  거래소구분
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  거래상태
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  거래 가능 전환일
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ listing, application }) => {
                const selected = listing.code === selectedCode;
                return (
                  <tr
                    key={listing.code}
                    className={`relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                      <Link
                        href={`${listingHref(query, { id: listing.code })}#detail`}
                        aria-current={selected ? "true" : undefined}
                        className="font-medium text-foreground before:absolute before:inset-0"
                      >
                        {listing.code}
                      </Link>
                    </td>
                    <td className="truncate px-2 py-3.5 font-bold">
                      {listing.name}
                    </td>
                    <td className="px-2 py-3.5">{application.company.name}</td>
                    <td className="whitespace-nowrap px-2 py-3.5">
                      {assetTypeOf(application)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5">
                      {listing.exchange}
                    </td>
                    <td className="px-2 py-3.5">
                      <ListingStatusText status={listing.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                      {listing.tradableAt
                        ? kstDateKey(listing.tradableAt)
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
          href={listingHref(query, { page: 1 })}
          aria-label="첫 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          «
        </Link>
        {pages.map((page) => (
          <Link
            key={page}
            href={listingHref(query, { page })}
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
          href={listingHref(query, { page: pageCount })}
          aria-label="마지막 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          »
        </Link>
      </nav>
    </section>
  );
}
