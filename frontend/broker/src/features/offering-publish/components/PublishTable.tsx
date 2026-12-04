import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { eokWonLabel } from "@/features/applications/metrics";
import { typeOf } from "@/features/contracts/store";
import { CompanyAvatar } from "@/shared/ui/CompanyAvatar";
import { publishHref } from "../query";
import { type PublishRow } from "../store";
import type { PublishQuery } from "../types";
import { PublishPill, SubscriptionPill } from "./PhasePill";

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export const PublishTable = asyncView(async function PublishTable({
  items,
  totalCount,
  query,
  selectedNo,
}: {
  items: PublishRow[];
  totalCount: number;
  query: PublishQuery;
  selectedNo?: string;
}) {
  const periods = await Promise.all(
    items.map((row) =>
      read<typeof import("../store").periodLabelOf>(
        "features/offering-publish/store/periodLabelOf",
        row.offering,
      ),
    ),
  );
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <section
      aria-label="공모상품 목록"
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        공모상품 목록
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          조건에 맞는 공모상품이 없습니다.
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
                  상품 유형
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  공모 모집금액
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  청약 기간
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  공개 상태
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  청약 상태
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((row, index) => {
                const { application } = row.offering.product;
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
                        href={`${publishHref(query, { id: row.productNo })}#detail`}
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
                      {typeOf(application)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {eokWonLabel(application.offer.targetAmountWon)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                      {periods[index]}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <PublishPill phase={row.phase} />
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <SubscriptionPill phase={row.phase} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pageCount > 1 && (
        <nav
          aria-label="페이지 이동"
          className="flex items-center justify-center gap-1 pt-5"
        >
          <Link
            href={publishHref(query, { page: 1 })}
            aria-label="첫 페이지"
            className={`${pagerButton} text-muted hover:text-accent`}
          >
            «
          </Link>
          {pages.map((page) => (
            <Link
              key={page}
              href={publishHref(query, { page })}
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
            href={publishHref(query, { page: pageCount })}
            aria-label="마지막 페이지"
            className={`${pagerButton} text-muted hover:text-accent`}
          >
            »
          </Link>
        </nav>
      )}
    </section>
  );
});
