import Link from "@/shared/ui/Link";
import { formatKstDate } from "@/shared/lib/datetime";
import { reviewHref, type ReviewQuery } from "../query";
import { REVIEW_STAGE_LABELS, stageOf, type ReviewStage } from "../stage";
import type { Application } from "../types";

const stageText: Record<ReviewStage, string> = {
  RECEIVED: "text-foreground/75",
  IN_REVIEW: "text-accent",
  COMPLETED: "text-emerald-700",
  REJECTED: "text-up",
};

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function ReviewListPanel({
  items,
  totalCount,
  query,
  selectedId,
}: {
  items: Application[];
  totalCount: number;
  query: ReviewQuery;
  selectedId?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <section
      aria-label="사업 심사 신청 목록"
      className="flex flex-col rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        사업 심사 신청 목록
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
                <th
                  scope="col"
                  className="whitespace-nowrap px-3 py-2.5 text-left font-medium"
                >
                  신청번호
                </th>
                <th
                  scope="col"
                  className="w-full px-2 py-2.5 text-left font-medium"
                >
                  사업명
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-2.5 text-left font-medium"
                >
                  기업명
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-2.5 text-center font-medium"
                >
                  접수일
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-3 py-2.5 text-center font-medium"
                >
                  상태
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((application) => {
                const selected = application.id === selectedId;
                const stage = stageOf(application.status);
                return (
                  <tr
                    key={application.id}
                    className={`relative border-b border-line/70 transition-colors ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="whitespace-nowrap px-3 py-4 tabular-nums text-foreground/85">
                      {application.id}
                    </td>
                    <td className="w-full px-2 py-4 font-bold">
                      <Link
                        href={reviewHref(query, { id: application.id })}
                        scroll={false}
                        aria-current={selected ? "true" : undefined}
                        className="before:absolute before:inset-0"
                      >
                        {application.project.title}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-2 py-4">
                      {application.company.name}
                    </td>
                    <td className="whitespace-nowrap px-2 py-4 text-center tabular-nums text-foreground/85">
                      {formatKstDate(application.submittedAt)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-4 text-center font-bold ${stageText[stage]}`}
                    >
                      {REVIEW_STAGE_LABELS[stage]}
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
          href={reviewHref(query, { page: 1 })}
          aria-label="첫 페이지"
          aria-disabled={query.page === 1}
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          «
        </Link>
        {pages.map((page) => (
          <Link
            key={page}
            href={reviewHref(query, { page })}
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
          href={reviewHref(query, { page: pageCount })}
          aria-label="마지막 페이지"
          aria-disabled={query.page === pageCount}
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          »
        </Link>
      </nav>
    </section>
  );
}
