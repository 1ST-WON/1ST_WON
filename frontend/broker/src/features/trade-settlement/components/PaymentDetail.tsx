import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { type TradeRow } from "../store";
import { StepActions } from "./StepActions";
import { stepsFor } from "./steps";
import { InfoRows, StatusText, StepTrack, Timeline, panel } from "./ui";

function Money({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 py-2 ${strong ? "" : "border-b border-line/60 last:border-0"}`}
    >
      <dt className={strong ? "text-body font-bold" : "text-small text-muted"}>
        {label}
      </dt>
      <dd
        className={`tabular-nums ${strong ? "text-lead font-bold text-accent" : "text-small font-medium"}`}
      >
        {value}
      </dd>
    </div>
  );
}

/** 거래대금·수수료 결제 상세: 체결별 금액 산정, 재원 예약, 결제 단계를 보여 준다. */
export const PaymentDetail = asyncView(async function PaymentDetail({
  row,
}: {
  row: TradeRow;
}) {
  const { trade, settlement, amounts, status } = row;
  const reservation = await read<typeof import("../store").reservationOf>(
    "features/trade-settlement/store/reservationOf",
    row,
  );
  const { buyOrder, sellOrder } = trade;

  return (
    <section
      aria-label="체결 결제 상세"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-title-lg font-bold">체결 결제 상세</h2>
          <span className="text-small tabular-nums text-muted">
            {trade.id} · {trade.listingName}
          </span>
          <StatusText status={status} />
        </div>
        <StepActions tradeId={trade.id} status={status} variant="payment" />
      </header>

      {settlement.hold && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-up/30 bg-[#fdecee] px-4 py-3 text-small text-up"
        >
          <p className="font-bold">
            보류 · {settlement.hold.code}{" "}
            <span className="font-normal">
              ({formatKstDateTime(settlement.hold.at)})
            </span>
          </p>
          <p className="mt-0.5 break-words">{settlement.hold.reason}</p>
        </div>
      )}

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-3">
        <section aria-label="체결 정보" className={panel}>
          <h3 className="text-lead font-bold">체결 정보</h3>
          <div className="mt-3">
            <InfoRows
              rows={[
                ["체결ID", trade.id],
                ["종목", `${trade.listingName} (${trade.listingCode})`],
                ["체결시각", formatKstDateTime(trade.executedAt)],
                ["체결수량", formatUnits(trade.units)],
                ["체결가격", formatWon(trade.priceWon)],
                ["매수", `${buyOrder.investorName} · ${buyOrder.accountNo}`],
                [
                  "매수 주문",
                  `${buyOrder.id} (${formatWon(buyOrder.priceWon)} × ${formatUnits(buyOrder.units)})`,
                ],
                ["매도", `${sellOrder.investorName} · ${sellOrder.accountNo}`],
                [
                  "매도 주문",
                  `${sellOrder.id} (${formatWon(sellOrder.priceWon)} × ${formatUnits(sellOrder.units)})`,
                ],
              ]}
            />
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <section aria-label="대금·수수료 산정" className={panel}>
            <h3 className="text-lead font-bold">대금·수수료 산정</h3>
            <dl className="mt-3">
              <Money
                label="거래대금"
                value={formatWon(amounts.amount.toString())}
              />
              <Money
                label="매수 수수료(편도)"
                value={`+ ${formatWon(amounts.fee.toString())}`}
              />
              <Money
                label="매도 수수료(편도)"
                value={`− ${formatWon(amounts.fee.toString())}`}
              />
              <Money
                label="증권사 수수료 수익"
                value={formatWon(amounts.feeIncome.toString())}
              />
            </dl>
            <dl className="mt-2 rounded-xl bg-[#f4f6fa] px-4 py-2">
              <Money
                strong
                label="매수 차감액"
                value={formatWon(amounts.buyerDebit.toString())}
              />
              <Money
                strong
                label="매도 지급액"
                value={formatWon(amounts.sellerCredit.toString())}
              />
            </dl>
          </section>

          <section aria-label="재원·수량 예약" className={panel}>
            <h3 className="flex items-center justify-between text-lead font-bold">
              재원·수량 예약
              <span
                className={`text-small font-bold ${reservation.released ? "text-emerald-600" : "text-accent"}`}
              >
                {reservation.released ? "소진됨" : "예약 중"}
              </span>
            </h3>
            <div className="mt-3">
              <InfoRows
                labelWidth={132}
                rows={[
                  ["매수 예수금", formatWon(reservation.buyerCashWon)],
                  [
                    "이 체결에 묶인 재원",
                    reservation.released
                      ? "0원 (결제로 차감)"
                      : formatWon(reservation.buyerReservedWon),
                  ],
                  ["매도 확정 보유", formatUnits(reservation.sellerUnits)],
                  [
                    "이 체결에 묶인 수량",
                    reservation.released
                      ? "0좌 (이전으로 소진)"
                      : formatUnits(reservation.sellerReservedUnits),
                  ],
                ]}
              />
            </div>
          </section>
        </div>

        <section aria-label="결제 단계" className={panel}>
          <h3 className="text-lead font-bold">결제 단계</h3>
          <div className="mt-3">
            <StepTrack steps={stepsFor(settlement)} />
          </div>
          <h4 className="mt-5 text-body font-bold">처리 이력</h4>
          <div className="mt-3">
            <Timeline entries={settlement.history} />
          </div>
        </section>
      </div>
    </section>
  );
});
