import Link from "@/shared/ui/Link";
import { shorten } from "@/features/token-issuance/chain";
import { formatKstDate, formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import type { TradeRow } from "../store";
import { tradeHref, type Variant } from "../tabs";
import type { TradeQuery } from "../types";
import { StatusText } from "./ui";

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function TradeTable({
  variant,
  items,
  totalCount,
  query,
  selectedId,
}: {
  variant: Variant;
  items: TradeRow[];
  totalCount: number;
  query: TradeQuery;
  selectedId?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);
  const payment = variant === "payment";
  const title = payment ? "체결 결제 목록" : "권리이전 목록";
  const th = "px-2 py-3 font-medium";

  return (
    <section
      aria-label={title}
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        {title}
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          조건에 맞는 체결이 없습니다. 거래소 체결이 수신되면 이곳에 나타납니다.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[1180px] text-small">
            <thead>
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  체결ID
                </th>
                {!payment && (
                  <th scope="col" className={`${th} text-center`}>
                    거래일
                  </th>
                )}
                <th scope="col" className={`${th} text-left`}>
                  종목코드
                </th>
                <th scope="col" className={`${th} text-left`}>
                  상품명
                </th>
                <th scope="col" className={`${th} text-right`}>
                  {payment ? "체결수량" : "이전좌수"}
                </th>
                {payment && (
                  <th scope="col" className={`${th} text-right`}>
                    체결가격
                  </th>
                )}
                {payment ? (
                  <>
                    <th scope="col" className={`${th} text-right`}>
                      거래대금
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      편도 수수료
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      매수 차감액
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      매도 지급액
                    </th>
                  </>
                ) : (
                  <>
                    <th scope="col" className={`${th} text-left`}>
                      이전자(매도)
                    </th>
                    <th scope="col" className={`${th} text-left`}>
                      수령자(매수)
                    </th>
                    <th scope="col" className={`${th} text-left`}>
                      operationId
                    </th>
                    <th scope="col" className={`${th} text-left`}>
                      txHash
                    </th>
                  </>
                )}
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  {payment ? "결제상태" : "이전상태"}
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  {payment ? "체결시각" : "처리일"}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ trade, settlement, amounts, status }) => {
                const selected = trade.id === selectedId;
                return (
                  <tr
                    key={trade.id}
                    className={`relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${
                      selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                      <Link
                        href={`${tradeHref(variant, query, { id: trade.id })}#detail`}
                        aria-current={selected ? "true" : undefined}
                        className="font-medium text-foreground before:absolute before:inset-0"
                      >
                        {trade.id}
                      </Link>
                    </td>
                    {!payment && (
                      <td className="whitespace-nowrap px-2 py-3.5 text-center tabular-nums">
                        {formatKstDate(trade.executedAt)}
                      </td>
                    )}
                    <td className="whitespace-nowrap px-2 py-3.5 tabular-nums">
                      {trade.listingCode}
                    </td>
                    <td className="px-2 py-3.5 font-bold">
                      {trade.listingName}
                    </td>
                    <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                      {formatUnits(trade.units)}
                    </td>
                    {payment && (
                      <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                        {formatWon(trade.priceWon)}
                      </td>
                    )}
                    {payment ? (
                      <>
                        <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                          {formatWon(amounts.amount.toString())}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                          {formatWon(amounts.fee.toString())}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                          {formatWon(amounts.buyerDebit.toString())}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                          {formatWon(amounts.sellerCredit.toString())}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="whitespace-nowrap px-2 py-3.5 tabular-nums">
                          {trade.sellOrder.accountNo}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3.5 tabular-nums">
                          {trade.buyOrder.accountNo}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3.5 tabular-nums">
                          {settlement.transfer?.operationId ?? "-"}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3.5 tabular-nums">
                          {settlement.transfer
                            ? shorten(settlement.transfer.txHash)
                            : "-"}
                        </td>
                      </>
                    )}
                    <td className="px-4 py-3.5">
                      <StatusText status={status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                      {payment
                        ? formatKstDateTime(trade.executedAt)
                        : settlement.settledAt
                          ? formatKstDateTime(settlement.settledAt)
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
          href={tradeHref(variant, query, { page: 1 })}
          aria-label="첫 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          «
        </Link>
        {pages.map((page) => (
          <Link
            key={page}
            href={tradeHref(variant, query, { page })}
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
          href={tradeHref(variant, query, { page: pageCount })}
          aria-label="마지막 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          »
        </Link>
      </nav>
    </section>
  );
}
