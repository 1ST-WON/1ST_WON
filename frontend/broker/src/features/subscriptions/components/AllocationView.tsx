import { asyncView } from "@/shared/ui/asyncView";
import Link from "@/shared/ui/Link";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { formatBp } from "@/shared/lib/percent";
import { Card } from "@/shared/ui/Card";
import { ConfirmActionButton } from "@/shared/ui/ConfirmActionButton";
import { RuleList } from "@/shared/ui/form";
import { confirmAllocationAction, runAllocationAction } from "../actions";
import { ALLOCATION_OUTCOME_LABELS, type AllocationOutcome } from "../types";
import { SubscriptionHeader, loadListing } from "./SubscriptionHeader";

const outcomeTone: Record<AllocationOutcome, string> = {
  OVERSUBSCRIBED: "bg-brand-soft text-accent",
  FULLY_SUBSCRIBED: "bg-emerald-50 text-emerald-700",
  PARTIAL: "bg-[#fff8e6] text-[#8a5a00]",
  FAILED: "bg-[#fdecee] text-up",
};

export const AllocationView = asyncView(async function AllocationView({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { listing, phase } = await loadListing(params);
  const { offering, book } = listing;
  const { application, settings } = offering.product;
  const { terms, structure } = settings;
  const { closing, allocation } = book;
  const id = application.id;
  const confirmed = Boolean(allocation?.confirmedAt);

  return (
    <>
      <SubscriptionHeader
        listing={listing}
        phase={phase}
        current="allocation"
      />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          {!closing ? (
            <Card>
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <p className="text-lead font-bold">
                  청약 마감 처리 후 배정할 수 있습니다.
                </p>
                <Link
                  href={`/subscriptions/${id}`}
                  className="mt-1 flex h-11 items-center rounded-xl bg-accent px-6 text-body font-bold text-white transition hover:brightness-95"
                >
                  청약 현황으로 이동
                </Link>
              </div>
            </Card>
          ) : !allocation ? (
            <Card title="배정 실행">
              <p className="mb-4 text-body text-foreground/80">
                마감 집계 {closing.investorCount}명 ·{" "}
                {formatUnits(closing.totalUnits)}으로 배정을 계산합니다. 계산
                결과를 확인한 뒤 확정합니다.
              </p>
              <ConfirmActionButton
                label="배정 실행"
                action={runAllocationAction.bind(null, id)}
              />
            </Card>
          ) : (
            <>
              <Card
                title="배정 결과"
                action={
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-caption font-bold ${outcomeTone[allocation.outcome]}`}
                  >
                    {ALLOCATION_OUTCOME_LABELS[allocation.outcome]}
                  </span>
                }
              >
                {allocation.outcome === "FAILED" && (
                  <p className="mb-4 rounded-xl bg-[#fdecee] px-4 py-3 text-body font-medium text-up">
                    총 신청 좌수가 최소 성립 좌수(
                    {terms && formatUnits(terms.minUnits)})에 못 미쳐 모집을
                    취소합니다. 모든 청약자의 증거금을 전액 환불합니다.
                  </p>
                )}
                <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    ["모집 좌수", terms ? formatUnits(terms.units) : "—"],
                    ["신청 좌수", formatUnits(allocation.requestedUnits)],
                    ["최소 성립", terms ? formatUnits(terms.minUnits) : "—"],
                    ["발행 좌수", formatUnits(allocation.issuedUnits)],
                    ["미발행 소멸", formatUnits(allocation.lapsedUnits)],
                    [
                      "투자자 몫 (적용)",
                      structure
                        ? `${formatBp(allocation.investorShareBp)}${
                            allocation.investorShareBp !==
                            structure.investorShareBp
                              ? ` (설계 ${formatBp(structure.investorShareBp)})`
                              : ""
                          }`
                        : "—",
                    ],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-xl bg-[#f1f5fb] px-3 py-2.5"
                    >
                      <dt className="text-caption text-muted">{label}</dt>
                      <dd className="mt-0.5 text-body font-bold tabular-nums">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-caption tabular-nums text-muted">
                  계산 {allocation.computedBy} ·{" "}
                  {formatKstDateTime(allocation.computedAt)}
                  {allocation.confirmedAt &&
                    ` · 확정 ${allocation.confirmedBy} · ${formatKstDateTime(allocation.confirmedAt)}`}
                </p>
              </Card>

              <Card title={`투자자별 배정 (${allocation.rows.length}명)`}>
                <div className="max-h-[560px] overflow-auto">
                  <table className="w-full min-w-[720px] text-small">
                    <thead className="sticky top-0">
                      <tr className="bg-[#f1f4f9] text-muted">
                        <th
                          scope="col"
                          className="px-3 py-2 text-left font-medium"
                        >
                          접수 순
                        </th>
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
                          신청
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
                          납입(증거금 차감)
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2 text-right font-medium"
                        >
                          환불 예정
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {allocation.rows.map((row, index) => (
                        <tr key={row.investorId}>
                          <td className="px-3 py-2 text-muted">
                            {index + 1}
                            <span className="ml-2 text-caption">
                              {formatKstDateTime(row.firstSubscribedAt)}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            {row.investorName}{" "}
                            <span className="text-caption text-muted">
                              {row.investorId}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            {formatUnits(row.requestedUnits)}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-bold ${row.allocatedUnits === "0" ? "text-up" : "text-accent"}`}
                          >
                            {formatUnits(row.allocatedUnits)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {formatWon(row.paymentWon)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {formatWon(row.refundWon)}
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
          {allocation && !confirmed && (
            <Card title="배정 확정">
              <p className="mb-3 text-small text-muted">
                확정하면 수정할 수 없고, 투자자 MTS에 배정 결과가 표시됩니다.
                배정 금액은 증거금에서 차감해 납입 완료로 처리합니다.
              </p>
              <div className="flex flex-col gap-2">
                <ConfirmActionButton
                  label="배정 확정"
                  confirmText="배정 결과를 확정할까요? 확정 후에는 수정할 수 없습니다."
                  confirmLabel="확정"
                  successText="배정을 확정했습니다."
                  action={confirmAllocationAction.bind(null, id)}
                />
                <ConfirmActionButton
                  label="다시 계산"
                  tone="outline"
                  action={runAllocationAction.bind(null, id)}
                />
              </div>
            </Card>
          )}
          {confirmed && (
            <Card title="다음 단계">
              <div className="flex flex-col gap-2 text-small">
                <Link
                  href={`/subscriptions/${id}/refunds`}
                  className="rounded-xl border border-line px-4 py-3 font-bold transition hover:border-accent hover:text-accent"
                >
                  증거금 환불 처리 →
                </Link>
                {allocation?.outcome !== "FAILED" && (
                  <Link
                    href={`/offerings/${id}/issuance`}
                    className="rounded-xl border border-line px-4 py-3 font-bold transition hover:border-accent hover:text-accent"
                  >
                    발행 요청 →
                  </Link>
                )}
              </div>
            </Card>
          )}
          <Card title="배정 기준">
            <RuleList
              items={[
                "총 신청 좌수가 최소 성립 좌수 미만이면 모집을 취소하고 전액 환불합니다.",
                "최소 성립 이상 · 모집 좌수 이하면 신청 수량 그대로 배정하고 모인 만큼 발행합니다.",
                "모집 좌수를 넘으면 균등 배분하고, 남는 좌수는 청약 접수 시각 순으로 배정합니다.",
                "투자자 수가 모집 좌수보다 많으면 접수 시각 순으로 1좌씩, 나머지는 0좌(전액 환불)입니다.",
                "배정 합계는 모집 좌수를 넘지 않고, 미발행 좌수는 소멸합니다.",
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
});
