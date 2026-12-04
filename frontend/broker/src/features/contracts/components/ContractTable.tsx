import Link from "@/shared/ui/Link";
import { approvedAmountOf, eokWonLabel } from "@/features/applications/metrics";
import { formatKstDate } from "@/shared/lib/datetime";
import { contractsHref } from "../query";
import type { ContractRow } from "../store";
import { NEXT_TASK_LABELS, type ContractQuery } from "../types";
import { ContractStatusBadge } from "./ContractStatusBadge";

export function ContractTable({
  rows,
  query,
  selectedId,
}: {
  rows: ContractRow[];
  query: ContractQuery;
  selectedId?: string;
}) {
  return (
    <section
      aria-label="투자계약 목록"
      className="rounded-2xl border border-line bg-white px-2 py-2 shadow-card"
    >
      {rows.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          조건에 맞는 계약이 없습니다.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-small">
            <thead>
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  계약번호
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  사업명
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  기업명
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  계약 유형
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  계약금액
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  수익배분 비율
                </th>
                <th scope="col" className="px-2 py-3 text-center font-medium">
                  계약일
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  계약 상태
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  다음 업무
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ contract, application }) => {
                const selected = contract.id === selectedId;
                const href = contractsHref(query, { id: contract.id });
                return (
                  <tr
                    key={contract.id}
                    className={`relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                      <Link
                        href={`${href}#detail`}
                        aria-current={selected ? "true" : undefined}
                        className="font-medium text-foreground before:absolute before:inset-0"
                      >
                        {contract.id}
                      </Link>
                    </td>
                    <td className="px-2 py-3.5 font-bold">
                      {application.project.title}
                    </td>
                    <td className="px-2 py-3.5">{application.company.name}</td>
                    <td className="whitespace-nowrap px-2 py-3.5">
                      {contract.type}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {eokWonLabel(approvedAmountOf(application))}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      기업 {contract.companySharePercent}% / 투자자{" "}
                      {100 - contract.companySharePercent}%
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-center tabular-nums">
                      {formatKstDate(contract.draftedAt)}
                    </td>
                    <td className="px-2 py-3.5">
                      <ContractStatusBadge status={contract.status} plain />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {NEXT_TASK_LABELS[contract.status]}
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
