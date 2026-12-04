import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import {
  averagePriceOf,
  filledAmountOf,
  filledUnitsOf,
  remainingUnitsOf,
  settlementDateOf,
  type OrderRow,
} from "../store";

import { SIDE_LABELS } from "../types";
import { OrderDetailClient, type OrderView } from "./OrderDetailClient";

const dash = "-";
const CHANGE_ACTIONS = /정정|취소/;

async function buildView({
  order,
  application,
  listingName,
  status,
}: OrderRow): Promise<OrderView> {
  const filled = filledUnitsOf(order);
  const remaining = remainingUnitsOf(order);
  const average = averagePriceOf(order);
  const settlement = settlementDateOf(order);
  const orderAmount = BigInt(order.units) * BigInt(order.priceWon);
  // 정산 상태는 체결별 결제 진행(거래대금·수수료 결제 관리)에서 가져온다.
  const settlements = await Promise.all(
    order.fills.map(
      async (fill) =>
        (
          await read<
            typeof import("@/features/trade-settlement/store").getTradeRow
          >("features/trade-settlement/store/getTradeRow", fill.id)
        )?.status,
    ),
  );
  const settledCount = settlements.filter(
    (value) => value === "SETTLED",
  ).length;
  const settlementLabel =
    settlements.length === 0
      ? dash
      : settledCount === settlements.length
        ? "결제 완료"
        : settlements.some((value) => value === "ON_HOLD")
          ? `보류 (완료 ${settledCount}/${settlements.length}건)`
          : `결제 진행 중 (완료 ${settledCount}/${settlements.length}건)`;
  const allSettled =
    settlements.length > 0 && settledCount === settlements.length;

  const timeline: OrderView["timeline"] = [...order.history];
  if (settlement)
    timeline.push({
      at: settlement,
      actor: "시스템",
      action: "결제 처리 예정",
      future: true,
    });

  return {
    orderId: order.id,
    title: listingName,
    status,
    basic: [
      ["주문번호", order.id],
      ["종목코드", order.listingCode],
      ["상품명", listingName],
      ["기업명", application.company.name],
      ["주문구분", SIDE_LABELS[order.side]],
      ["주문수량", formatUnits(order.units)],
      ["주문단가", formatWon(order.priceWon)],
      ["주문금액", formatWon(orderAmount.toString())],
      ["주문시각", formatKstDateTime(order.orderedAt)],
    ],
    summary: [
      ["총 체결수량", formatUnits(filled.toString())],
      ["평균 체결가", average ? formatWon(average) : dash],
      ["총 체결금액", formatWon(filledAmountOf(order).toString())],
      ["미체결수량", formatUnits(remaining.toString())],
      ["결제예정일", settlement ?? dash],
      ["정산상태", settlementLabel],
    ],
    steps: [
      { label: "주문 접수", state: "done" },
      {
        label: "매매 체결",
        state:
          status === "FILLED" || status === "CANCELLED"
            ? filled > BigInt(0)
              ? "done"
              : "todo"
            : filled > BigInt(0)
              ? "current"
              : "todo",
      },
      {
        label: allSettled ? "결제 완료" : "결제 대기",
        state: allSettled ? "done" : filled > BigInt(0) ? "current" : "todo",
      },
    ],
    timeline,
    fills: order.fills,
    changes: order.history.filter((entry) => CHANGE_ACTIONS.test(entry.action)),
    investor: [
      ["투자자", order.investorName],
      ["고객계좌", order.accountNo],
      ["주문구분", SIDE_LABELS[order.side]],
      [
        "매도 가능 수량",
        order.side === "SELL"
          ? formatUnits(
              (
                await read<typeof import("../store").sellableUnits>(
                  "features/order-management/store/sellableUnits",
                  order.listingCode,
                  order.accountNo,
                )
              ).toString(),
            )
          : "해당 없음 (매수 주문)",
      ],
    ],
  };
}

export const OrderDetail = asyncView(async function OrderDetail({
  row,
}: {
  row: OrderRow;
}) {
  const view = await buildView(row);
  // 체결·정정·취소로 이력이 바뀌면 탭과 대화상자 상태를 서버 값으로 다시 맞춘다.
  return (
    <OrderDetailClient
      key={`${view.orderId}-${view.status}-${view.timeline.length}`}
      view={view}
    />
  );
});
