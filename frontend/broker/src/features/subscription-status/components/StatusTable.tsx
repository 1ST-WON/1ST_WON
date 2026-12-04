import Link from "@/shared/ui/Link";
import { eokWonLabel } from "@/features/applications/metrics";
import { kstDateKey } from "@/shared/lib/datetime";
import { CompanyAvatar } from "@/shared/ui/CompanyAvatar";
import { statusHref } from "../query";
import type { StatusRow } from "../store";
import type { StatusQuery } from "../types";
import { StageText } from "./StageText";

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function wonLabel(amountWon: string): string {
  return BigInt(amountWon) === BigInt(0) ? "0원" : eokWonLabel(amountWon);
}

export function StatusTable({
  items,
  totalCount,
  query,
  selectedNo,
}: {
  items: StatusRow[];
  totalCount: number;
  query: StatusQuery;
  selectedNo?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <section
      aria-label="청약상품 목록"
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        청약상품 목록
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          청약 대상 상품이 없습니다. 공개 완료된 상품만 이곳에 나타납니다.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[1040px] text-small">
            <thead>
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  상품번호
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  상품명
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  기업명
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  증권 유형
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  공모 모집금액
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  누적 청약금액
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  달성률
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  청약 기간
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  청약 상태
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => {
                const { application } = row.listing.offering.product;
                const publication = row.listing.offering.record.publication;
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
                        href={`${statusHref(query, { id: row.productNo })}#detail`}
                        aria-current={selected ? "true" : undefined}
                        className="font-medium text-foreground before:absolute before:inset-0"
                      >
                        {row.productNo}
                      </Link>
                    </td>
                    <td className="px-2 py-3.5 font-bold">
                      {application.project.title}
                    </td>
                    <td className="px-2 py-3.5">
                      <span className="flex items-center gap-2.5">
                        <CompanyAvatar name={application.company.name} />
                        {application.company.name}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5">
                      투자계약증권
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {eokWonLabel(
                        row.listing.offering.product.settings.terms
                          ?.totalAmountWon ?? "0",
                      )}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {wonLabel(row.totalDepositWon)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {Math.round(row.achievementPercent)}%
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                      {publication
                        ? `${kstDateKey(publication.openAt)} ~ ${kstDateKey(publication.closeAt)}`
                        : "-"}
                    </td>
                    <td className="px-4 py-3.5">
                      <StageText stage={row.stage} />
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
          href={statusHref(query, { page: 1 })}
          aria-label="첫 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          «
        </Link>
        {pages.map((page) => (
          <Link
            key={page}
            href={statusHref(query, { page })}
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
          href={statusHref(query, { page: pageCount })}
          aria-label="마지막 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          »
        </Link>
      </nav>
    </section>
  );
}
