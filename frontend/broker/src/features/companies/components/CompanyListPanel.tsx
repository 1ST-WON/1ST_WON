import Link from "@/shared/ui/Link";
import { formatKstDate } from "@/shared/lib/datetime";
import { companiesHref } from "../query";
import type { CompanyListQuery, CompanyRegistration } from "../types";

export function CompanyListPanel({
  items,
  totalCount,
  query,
  selectedId,
}: {
  items: CompanyRegistration[];
  totalCount: number;
  query: CompanyListQuery;
  selectedId?: string;
}) {
  return (
    <section
      aria-label="기업 등록 신청 목록"
      className="flex flex-col rounded-2xl border border-line bg-white px-3 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        기업 등록 신청 목록
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>

      {items.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          조건에 맞는 신청이 없습니다.
        </p>
      ) : (
        <div className="mt-4 max-h-[560px] overflow-y-auto">
          <table className="w-full text-small">
            <thead className="sticky top-0 z-10">
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className="px-4 py-2.5 text-left font-medium">
                  신청번호
                </th>
                <th scope="col" className="px-2 py-2.5 text-left font-medium">
                  기업명
                </th>
                <th scope="col" className="px-2 py-2.5 text-left font-medium">
                  담당자
                </th>
                <th scope="col" className="px-4 py-2.5 text-center font-medium">
                  제출일
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((company) => {
                const selected = company.id === selectedId;
                return (
                  <tr
                    key={company.id}
                    className={`relative border-b border-line/70 transition-colors ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="px-4 py-4 tabular-nums text-foreground">
                      {company.id}
                    </td>
                    <td className="px-2 py-4 font-bold">
                      <Link
                        href={companiesHref(query, { id: company.id })}
                        scroll={false}
                        aria-current={selected ? "true" : undefined}
                        className="before:absolute before:inset-0"
                      >
                        {company.name}
                      </Link>
                    </td>
                    <td className="px-2 py-4">{company.manager.name}</td>
                    <td className="px-4 py-4 text-center tabular-nums text-foreground/85">
                      {formatKstDate(company.appliedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
