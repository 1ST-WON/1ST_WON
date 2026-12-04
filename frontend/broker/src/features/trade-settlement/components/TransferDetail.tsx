import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";

import { shorten } from "@/features/token-issuance/chain";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits } from "@/shared/lib/money";
import { isTradeSettled } from "../balances";
import { type TradeRow } from "../store";
import { CHAIN_ID, NETWORK_NAME, TOKEN_STANDARD_NAME } from "../types";
import { StepActions } from "./StepActions";
import { stepsFor } from "./steps";
import {
  CheckList,
  InfoRows,
  StatusText,
  StepTrack,
  Timeline,
  panel,
} from "./ui";

const FINALIZE_LABELS = [
  "성공 영수증",
  "finalized 블록",
  "Transfer 로그 일치",
  "중복 반영 없음",
];

function LedgerRow({
  role,
  holder,
  before,
  delta,
  after,
  settled,
}: {
  role: string;
  holder: string;
  before: bigint;
  delta: bigint;
  after: bigint;
  settled: boolean;
}) {
  return (
    <tr className="border-b border-line/70 last:border-0">
      <td className="px-3 py-2.5">
        <p className="font-bold">{role}</p>
        <p className="text-caption tabular-nums text-muted">{holder}</p>
      </td>
      <td className="px-3 py-2.5 text-right tabular-nums">
        {formatUnits(before.toString())}
      </td>
      <td
        className={`px-3 py-2.5 text-right font-bold tabular-nums ${delta < BigInt(0) ? "text-up" : "text-accent"}`}
      >
        {delta < BigInt(0) ? "−" : "+"}
        {formatUnits(
          delta < BigInt(0) ? (-delta).toString() : delta.toString(),
        )}
      </td>
      <td className="px-3 py-2.5 text-right tabular-nums">
        {formatUnits(after.toString())}
        {!settled && (
          <span className="ml-1 text-caption text-muted">(예정)</span>
        )}
      </td>
    </tr>
  );
}

/** 권리이전·계좌부 반영 상세: 온체인 증빙, 이전 직전·finalized 검증, 계좌부 변동을 보여 준다. */
export const TransferDetail = asyncView(async function TransferDetail({
  row,
}: {
  row: TradeRow;
}) {
  const { trade, settlement, status } = row;
  const { transfer } = settlement;
  const settled = isTradeSettled(trade.id);
  const units = BigInt(trade.units);
  const buyerNow = await read<
    typeof import("@/features/order-management/store").confirmedUnitsOf
  >(
    "features/order-management/store/confirmedUnitsOf",
    trade.listingCode,
    trade.buyOrder.accountNo,
  );
  const sellerNow = await read<
    typeof import("@/features/order-management/store").confirmedUnitsOf
  >(
    "features/order-management/store/confirmedUnitsOf",
    trade.listingCode,
    trade.sellOrder.accountNo,
  );
  // 반영이 끝났으면 지금 값이 이전 후 값이다. 반영 전이면 지금 값이 이전 전 값이다.
  const buyer = settled
    ? { before: buyerNow - units, after: buyerNow }
    : { before: buyerNow, after: buyerNow + units };
  const seller = settled
    ? { before: sellerNow + units, after: sellerNow }
    : { before: sellerNow, after: sellerNow - units };
  const preChecks =
    transfer?.preChecks ??
    (await read<typeof import("../store").preTransferChecks>(
      "features/trade-settlement/store/preTransferChecks",
      row,
    ));

  return (
    <section
      aria-label="권리이전 상세"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-title-lg font-bold">권리이전 상세</h2>
          <span className="text-small tabular-nums text-muted">
            {trade.id} · {trade.listingName}
          </span>
          <StatusText status={status} />
        </div>
        <StepActions tradeId={trade.id} status={status} variant="transfer" />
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
        <div className="flex flex-col gap-4">
          <section aria-label="온체인 증빙" className={panel}>
            <h3 className="text-lead font-bold">온체인 증빙</h3>
            <div className="mt-3">
              <InfoRows
                rows={[
                  ["체결ID", trade.id],
                  ["operationId", transfer?.operationId ?? "-"],
                  ["txHash", transfer ? shorten(transfer.txHash) : "-"],
                  ["네트워크", `${NETWORK_NAME} (chainId ${CHAIN_ID})`],
                  [
                    "토큰",
                    `${TOKEN_STANDARD_NAME}${transfer ? ` · ${shorten(transfer.tokenAddress)}` : ""}`,
                  ],
                  [
                    "송신(매도)",
                    transfer ? shorten(transfer.fromAddress) : "-",
                  ],
                  ["수신(매수)", transfer ? shorten(transfer.toAddress) : "-"],
                  ["이전 좌수", formatUnits(trade.units)],
                  [
                    "블록 / logIndex",
                    transfer?.blockNumber !== undefined
                      ? `#${transfer.blockNumber.toLocaleString("ko-KR")} / ${transfer.logIndex}`
                      : "-",
                  ],
                  [
                    "이전 요청",
                    transfer ? formatKstDateTime(transfer.requestedAt) : "-",
                  ],
                  [
                    "온체인 확정",
                    transfer?.finalizedAt
                      ? formatKstDateTime(transfer.finalizedAt)
                      : "-",
                  ],
                ]}
              />
            </div>
          </section>

          <section aria-label="계좌부 변동" className={panel}>
            <h3 className="flex items-center justify-between text-lead font-bold">
              계좌부 변동
              <span
                className={`text-small font-bold ${settled ? "text-emerald-600" : "text-accent"}`}
              >
                {settled ? "DB 반영 완료" : "반영 대기"}
              </span>
            </h3>
            <table className="mt-3 w-full text-small">
              <thead className="bg-[#f1f4f9] text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    계좌
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    이전 전
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    변동
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    이전 후
                  </th>
                </tr>
              </thead>
              <tbody>
                <LedgerRow
                  role="매도"
                  holder={trade.sellOrder.accountNo}
                  before={seller.before}
                  delta={-units}
                  after={seller.after}
                  settled={settled}
                />
                <LedgerRow
                  role="매수"
                  holder={trade.buyOrder.accountNo}
                  before={buyer.before}
                  delta={units}
                  after={buyer.after}
                  settled={settled}
                />
              </tbody>
            </table>
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section aria-label="이전 직전 확인" className={panel}>
            <h3 className="flex items-center justify-between text-lead font-bold">
              이전 직전 확인
              <span className="text-caption font-normal text-muted">
                {transfer ? "요청 시점 결과" : "현재 기준 미리보기"}
              </span>
            </h3>
            <div className="mt-3">
              <CheckList checks={preChecks} />
            </div>
          </section>
          <section aria-label="finalized 증빙 검증" className={panel}>
            <h3 className="text-lead font-bold">finalized 증빙 검증</h3>
            <div className="mt-3">
              <CheckList
                checks={transfer?.proofChecks}
                pendingLabels={FINALIZE_LABELS}
              />
            </div>
          </section>
        </div>

        <section aria-label="이전 단계" className={panel}>
          <h3 className="text-lead font-bold">이전 단계</h3>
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
