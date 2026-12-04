import Link from "@/shared/ui/Link";
import { formatKstDate } from "@/shared/lib/datetime";
import { requestsHref } from "../query";
import type { RequestRow } from "../store";
import {
  REQUEST_STATUS_LABELS,
  type RequestQuery,
  type RequestStatus,
} from "../types";

const statusText: Record<RequestStatus, string> = {
  WAITING: "text-foreground/75",
  RECEIVED: "text-accent",
  CONTRACT: "text-emerald-700",
  REJECTED: "text-up",
};

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function RequestListPanel({
  items,
  totalCount,
  query,
  selectedId,
}: {
  items: RequestRow[];
  totalCount: number;
  query: RequestQuery;
  selectedId?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <section
      aria-label="발행 신청 목록"
      className="flex flex-col rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        발행 신청 목록
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>

      {items.length === 0 ? (
        <p className="py-24 text-center text-body text-muted">
          조건에 맞는 신청이 없습니다.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-small">
            <thead>
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className="px-4 py-2.5 text-left font-medium">
                  신청번호
                </th>
                <th scope="col" className="px-2 py-2.5 text-left font-medium">
                  사업명
                </th>
                <th scope="col" className="px-2 py-2.5 text-left font-medium">
                  기업명
                </th>
                <th scope="col" className="px-2 py-2.5 text-center font-medium">
                  제출일
                </th>
                <th scope="col" className="px-4 py-2.5 text-center font-medium">
                  상태
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ request, application }) => {
                const selected = request.id === selectedId;
                return (
                  <tr
                    key={request.id}
                    className={`relative border-b border-line/70 transition-colors ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-4 tabular-nums text-foreground/85">
                      {request.id}
                    </td>
                    <td className="px-2 py-4 font-bold">
                      <Link
                        href={requestsHref(query, { id: request.id })}
                        scroll={false}
                        aria-current={selected ? "true" : undefined}
                        className="before:absolute before:inset-0"
                      >
                        {application.project.title}
                      </Link>
                    </td>
                    <td className="px-2 py-4">{application.company.name}</td>
                    <td className="whitespace-nowrap px-2 py-4 text-center tabular-nums text-foreground/85">
                      {formatKstDate(request.submittedAt)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-4 text-center font-bold ${statusText[request.status]}`}
                    >
                      {REQUEST_STATUS_LABELS[request.status]}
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
        className="mt-auto flex items-center justify-center gap-1 pt-6"
      >
        <Link
          href={requestsHref(query, { page: 1 })}
          aria-label="첫 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          «
        </Link>
        {pages.map((page) => (
          <Link
            key={page}
            href={requestsHref(query, { page })}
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
          href={requestsHref(query, { page: pageCount })}
          aria-label="마지막 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          »
        </Link>
      </nav>
    </section>
  );
}
