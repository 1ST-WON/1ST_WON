import Link from "@/shared/ui/Link";
import { formatUnits } from "@/shared/lib/money";
import { dotDate } from "../chain";
import { issueHref } from "../query";
import type { IssueRow } from "../store";
import { TOKEN_STANDARD, type IssueQuery } from "../types";
import { IssueStatusText } from "./IssueStatusText";

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function IssueTable({
  items,
  totalCount,
  query,
  selectedNo,
}: {
  items: IssueRow[];
  totalCount: number;
  query: IssueQuery;
  selectedNo?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <section
      aria-label="토큰 발행 목록"
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        토큰 발행 목록
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          발행 대상이 없습니다. 전자등록이 완료된 상품이 이곳에 나타납니다.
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
                  상품명
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  기업명
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  증권 유형
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  발행 좌수
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  토큰 표준
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  발행 상태
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  발행일
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  담당자
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ issuance, application }) => {
                const selected = issuance.productNo === selectedNo;
                return (
                  <tr
                    key={issuance.productNo}
                    className={`relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                      <Link
                        href={`${issueHref(query, { id: issuance.productNo })}#detail`}
                        aria-current={selected ? "true" : undefined}
                        className="font-medium text-foreground before:absolute before:inset-0"
                      >
                        {issuance.productNo}
                      </Link>
                    </td>
                    <td className="px-2 py-3.5 font-bold">
                      {application.project.title}
                    </td>
                    <td className="px-2 py-3.5">{application.company.name}</td>
                    <td className="whitespace-nowrap px-2 py-3.5">
                      투자계약증권
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatUnits(issuance.units)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {TOKEN_STANDARD}
                    </td>
                    <td className="px-4 py-3.5">
                      <IssueStatusText status={issuance.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                      {issuance.finalizedAt
                        ? dotDate(issuance.finalizedAt)
                        : "-"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {issuance.assignee}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {
        <nav
          aria-label="페이지 이동"
          className="flex items-center justify-center gap-1 pt-5"
        >
          <Link
            href={issueHref(query, { page: 1 })}
            aria-label="첫 페이지"
            className={`${pagerButton} text-muted hover:text-accent`}
          >
            «
          </Link>
          {pages.map((page) => (
            <Link
              key={page}
              href={issueHref(query, { page })}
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
            href={issueHref(query, { page: pageCount })}
            aria-label="마지막 페이지"
            className={`${pagerButton} text-muted hover:text-accent`}
          >
            »
          </Link>
        </nav>
      }
    </section>
  );
}
