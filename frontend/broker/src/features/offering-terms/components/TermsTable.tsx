import Link from "@/shared/ui/Link";
import { eokWonLabel } from "@/features/applications/metrics";
import { termsHref } from "../query";
import type { ConditionRow } from "../store";
import { approvedAmountOf } from "../rules";
import { SECURITY_TYPE, type TermsQuery } from "../types";
import { TermsStatusBadge } from "./TermsStatusBadge";

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function TermsTable({
  items,
  totalCount,
  query,
  selectedNo,
}: {
  items: ConditionRow[];
  totalCount: number;
  query: TermsQuery;
  selectedNo?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <section
      aria-label="발행·공모 조건 목록"
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        발행·공모 조건 목록
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          조건에 맞는 상품이 없습니다.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[960px] text-small">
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
                  심사 승인 조달금액
                </th>
                <th scope="col" className="px-6 py-3 text-left font-medium">
                  조건 상태
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  담당자
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ condition, application }) => {
                const selected = condition.productNo === selectedNo;
                return (
                  <tr
                    key={condition.productNo}
                    className={`relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                      <Link
                        href={`${termsHref(query, { id: condition.productNo })}#detail`}
                        aria-current={selected ? "true" : undefined}
                        className="font-medium text-foreground before:absolute before:inset-0"
                      >
                        {condition.productNo}
                      </Link>
                    </td>
                    <td className="px-2 py-3.5 font-bold">
                      {application.project.title}
                    </td>
                    <td className="px-2 py-3.5">{application.company.name}</td>
                    <td className="whitespace-nowrap px-2 py-3.5">
                      {SECURITY_TYPE}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {eokWonLabel(approvedAmountOf(application))}
                    </td>
                    <td className="px-6 py-3.5">
                      <TermsStatusBadge status={condition.status} plain />
                    </td>
                    <td className="px-4 py-3.5">{condition.assignee}</td>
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
            href={termsHref(query, { page: 1 })}
            aria-label="첫 페이지"
            className={`${pagerButton} text-muted hover:text-accent`}
          >
            «
          </Link>
          {pages.map((page) => (
            <Link
              key={page}
              href={termsHref(query, { page })}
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
            href={termsHref(query, { page: pageCount })}
            aria-label="마지막 페이지"
            className={`${pagerButton} text-muted hover:text-accent`}
          >
            »
          </Link>
        </nav>
      )}
    </section>
  );
}
