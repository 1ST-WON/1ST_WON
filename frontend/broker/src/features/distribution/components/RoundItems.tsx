import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import type { PayItemStatus } from "../types";
import { PayItemText } from "./common";

export interface ItemRow {
  accountNo: string;
  investorName: string;
  /** 기준 시각 보유 좌수. 없으면 열을 감춘다. */
  units?: string;
  amountWon: string;
  status?: PayItemStatus;
  attempts?: number;
  at?: string;
  note?: string;
}

/** 계좌별 분배금(또는 지급 결과) 표. 행이 많아도 높이를 제한해 스크롤한다. */
export function RoundItems({
  rows,
  emptyText,
}: {
  rows: ItemRow[];
  emptyText: string;
}) {
  if (rows.length === 0)
    return (
      <p className="py-8 text-center text-small text-muted">{emptyText}</p>
    );
  const withUnits = rows.some((row) => row.units !== undefined);
  const withStatus = rows.some((row) => row.status !== undefined);
  return (
    <div className="max-h-[360px] overflow-auto rounded-xl border border-line">
      <table className="w-full min-w-[520px] text-small">
        <thead className="sticky top-0 bg-[#f1f4f9] text-muted">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">
              계좌
            </th>
            <th scope="col" className="px-2 py-2.5 text-left font-medium">
              투자자
            </th>
            {withUnits && (
              <th scope="col" className="px-2 py-2.5 text-right font-medium">
                기준일 보유
              </th>
            )}
            <th scope="col" className="px-2 py-2.5 text-right font-medium">
              분배금
            </th>
            {withStatus && (
              <>
                <th scope="col" className="px-4 py-2.5 text-left font-medium">
                  지급상태
                </th>
                <th scope="col" className="px-2 py-2.5 text-right font-medium">
                  시도
                </th>
                <th scope="col" className="px-4 py-2.5 text-left font-medium">
                  처리 결과
                </th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.accountNo}
              className="border-b border-line/70 last:border-0"
            >
              <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">
                {row.accountNo}
              </td>
              <td className="px-2 py-2.5 font-medium">{row.investorName}</td>
              {withUnits && (
                <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">
                  {row.units ? formatUnits(row.units) : "-"}
                </td>
              )}
              <td className="whitespace-nowrap px-2 py-2.5 text-right font-bold tabular-nums">
                {formatWon(row.amountWon)}
              </td>
              {withStatus && (
                <>
                  <td className="px-4 py-2.5">
                    {row.status ? <PayItemText status={row.status} /> : "-"}
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">
                    {row.attempts ?? 0}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-caption tabular-nums ${row.status === "FAILED" ? "text-up" : "text-muted"}`}
                  >
                    {row.note ?? (row.at ? formatKstDateTime(row.at) : "-")}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
