import { asyncView } from "@/shared/ui/asyncView";
import Link from "@/shared/ui/Link";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon, sumWon } from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { ConfirmActionButton } from "@/shared/ui/ConfirmActionButton";
import { RuleList } from "@/shared/ui/form";
import { processRefundsAction } from "../actions";
import { DEPOSIT_RATE_PERCENT } from "../store";
import type { RefundStatus } from "../types";
import { SubscriptionHeader, loadListing } from "./SubscriptionHeader";

const REFUND_LABELS: Record<RefundStatus, string> = {
  NONE: "환불 없음",
  PENDING: "환불 대기",
  COMPLETED: "환불 완료",
};

const refundTone: Record<RefundStatus, string> = {
  NONE: "bg-[#eef1f5] text-foreground/60",
  PENDING: "bg-[#fff8e6] text-[#8a5a00]",
  COMPLETED: "bg-emerald-50 text-emerald-700",
};

export const RefundView = asyncView(async function RefundView({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { listing, phase } = await loadListing(params);
  const { allocation } = listing.book;
  const id = listing.offering.product.application.id;
  const confirmed = Boolean(allocation?.confirmedAt);
  const rows = allocation?.rows ?? [];
  const pending = rows.filter((row) => row.refundStatus === "PENDING");

  return (
    <>
      <SubscriptionHeader listing={listing} phase={phase} current="refunds" />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          {!confirmed ? (
            <Card>
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <p className="text-lead font-bold">
                  배정 결과를 확정한 뒤 환불할 수 있습니다.
                </p>
                <Link
                  href={`/subscriptions/${id}/allocation`}
                  className="mt-1 flex h-11 items-center rounded-xl bg-accent px-6 text-body font-bold text-white transition hover:brightness-95"
                >
                  배정 화면으로 이동
                </Link>
              </div>
            </Card>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  [
                    "증거금 총액",
                    formatWon(sumWon(rows.map((row) => row.depositWon))),
                  ],
                  [
                    "납입 (배정 금액)",
                    formatWon(sumWon(rows.map((row) => row.paymentWon))),
                  ],
                  [
                    "환불 총액",
                    formatWon(sumWon(rows.map((row) => row.refundWon))),
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-2xl border border-line bg-white px-5 py-4 shadow-card"
                  >
                    <p className="text-small text-muted">{label}</p>
                    <p className="mt-1 text-lead font-bold tabular-nums">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
              <Card title={`투자자별 환불 (${rows.length}명)`}>
                <div className="max-h-[560px] overflow-auto">
                  <table className="w-full min-w-[720px] text-small">
                    <thead className="sticky top-0">
                      <tr className="bg-[#f1f4f9] text-muted">
                        <th
                          scope="col"
                          className="px-3 py-2 text-left font-medium"
                        >
                          투자자
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2 text-right font-medium"
                        >
                          배정
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2 text-right font-medium"
                        >
                          증거금
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2 text-right font-medium"
                        >
                          납입
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2 text-right font-medium"
                        >
                          환불액
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2 text-center font-medium"
                        >
                          상태
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {rows.map((row) => (
                        <tr key={row.investorId}>
                          <td className="px-3 py-2">
                            {row.investorName}{" "}
                            <span className="text-caption text-muted">
                              {row.investorId}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            {formatUnits(row.allocatedUnits)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {formatWon(row.depositWon)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {formatWon(row.paymentWon)}
                          </td>
                          <td className="px-3 py-2 text-right font-bold">
                            {formatWon(row.refundWon)}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <span
                              className={`rounded-full px-2 py-0.5 text-caption font-bold ${refundTone[row.refundStatus]}`}
                            >
                              {REFUND_LABELS[row.refundStatus]}
                            </span>
                            {row.refundedAt && (
                              <span className="mt-0.5 block text-caption text-muted">
                                {formatKstDateTime(row.refundedAt)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </div>

        <div className="flex flex-col gap-5 xl:sticky xl:top-[90px]">
          {confirmed && (
            <Card title="환불 처리">
              {pending.length > 0 ? (
                <>
                  <p className="mb-3 text-small text-muted">
                    {pending.length}명에게{" "}
                    {formatWon(sumWon(pending.map((row) => row.refundWon)))}을
                    투자자 계좌로 환불합니다.
                  </p>
                  <ConfirmActionButton
                    label="환불 일괄 처리"
                    confirmText={`${pending.length}명에게 환불할까요? 처리 내역은 이력에 남습니다.`}
                    confirmLabel="환불 처리"
                    successText="환불을 처리했습니다."
                    action={processRefundsAction.bind(null, id)}
                  />
                </>
              ) : (
                <p className="rounded-xl bg-emerald-50 px-4 py-3 text-small font-bold text-emerald-700">
                  환불할 대상이 없습니다. 모든 환불이 끝났습니다.
                </p>
              )}
            </Card>
          )}
          <Card title="환불 기준">
            <RuleList
              items={[
                "환불액 = 증거금 − 납입액(배정 좌수 × 1좌 금액)",
                "0좌 배정자와 모집 취소 시에는 증거금을 전액 환불합니다.",
                "배정 금액은 증거금에서 차감하며 추가 납입은 없습니다.",
                `청약증거금 비율은 ${DEPOSIT_RATE_PERCENT}%입니다.`,
              ]}
              assumption="환불 이체는 시연 처리입니다(은행 연동 전)."
            />
          </Card>
        </div>
      </div>
    </>
  );
});
