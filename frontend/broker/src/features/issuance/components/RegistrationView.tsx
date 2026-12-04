import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits } from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { RuleList } from "@/shared/ui/form";
import { loadOffering } from "@/features/offerings/components/loadOffering";
import { OfferingHeader } from "@/features/offerings/components/OfferingHeader";
import { latestRequest, ledgerTotal } from "../store";
import { REGISTRATION_STATUS_LABELS, type RegistrationStatus } from "../types";
import { MockDepositoryPanel } from "./MockAgencyPanel";

const statusTone: Record<RegistrationStatus, string> = {
  AWAITING: "bg-brand-soft text-accent",
  REFLECTED: "bg-emerald-50 text-emerald-700",
  ON_HOLD: "bg-[#fdecee] text-up",
};

export const RegistrationView = asyncView(async function RegistrationView({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { offering, phase, prospectusCurrent } = await loadOffering(params);
  const id = offering.product.application.id;
  const issuance = await read<typeof import("../store").getIssuance>(
    "features/issuance/store/getIssuance",
    id,
  );
  const registration = issuance?.record.registration;
  const issuedUnits =
    (issuance && latestRequest(issuance.record)?.units) ?? "0";
  const lastResult = registration?.results.at(-1);

  return (
    <>
      <OfferingHeader
        offering={offering}
        current="registration"
        phase={phase}
        prospectusCurrent={prospectusCurrent}
      />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          {!registration ? (
            <Card>
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <p className="text-lead font-bold">
                  발행이 완료되면 전자등록 결과를 대조합니다.
                </p>
                <Link
                  href={`/offerings/${id}/issuance`}
                  className="mt-1 flex h-11 items-center rounded-xl bg-accent px-6 text-body font-bold text-white transition hover:brightness-95"
                >
                  발행 요청으로 이동
                </Link>
              </div>
            </Card>
          ) : (
            <>
              {registration.status === "ON_HOLD" && (
                <div
                  role="alert"
                  className="rounded-2xl border border-[#f3c4c9] bg-[#fdecee] px-5 py-4"
                >
                  <p className="text-body font-bold text-up">
                    수량이 일치하지 않아 보유 반영을 보류했습니다.
                  </p>
                  <p className="mt-1 text-small text-foreground/80">
                    자동으로 정정하지 않습니다. 예탁원과 고객계좌부를 확인한 뒤
                    결과를 다시 받아 주세요.
                  </p>
                </div>
              )}
              <Card
                title="수량 대조"
                action={
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-caption font-bold ${statusTone[registration.status]}`}
                  >
                    {REGISTRATION_STATUS_LABELS[registration.status]}
                  </span>
                }
              >
                <dl className="grid gap-3 sm:grid-cols-3">
                  {[
                    ["발행 좌수 (KoSTO)", formatUnits(issuedUnits), true],
                    [
                      "예탁원 전자등록 총량",
                      lastResult
                        ? formatUnits(lastResult.registeredUnits)
                        : "대기",
                      lastResult
                        ? lastResult.registeredUnits === issuedUnits
                        : true,
                    ],
                    [
                      "고객계좌부 보유 합계",
                      formatUnits(ledgerTotal(registration)),
                      ledgerTotal(registration) === issuedUnits,
                    ],
                  ].map(([label, value, ok]) => (
                    <div
                      key={String(label)}
                      className={`rounded-xl px-4 py-3 ${ok ? "bg-[#f1f5fb]" : "bg-[#fdecee]"}`}
                    >
                      <dt className="text-small text-muted">{label}</dt>
                      <dd
                        className={`mt-1 text-lead font-bold tabular-nums ${ok ? "" : "text-up"}`}
                      >
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {registration.reflectedAt && (
                  <p className="mt-3 text-small tabular-nums text-emerald-700">
                    보유 반영 완료 ·{" "}
                    {formatKstDateTime(registration.reflectedAt)}
                  </p>
                )}
              </Card>

              {registration.results.length > 0 && (
                <Card title="예탁원 결과 수신 이력">
                  <ol className="flex flex-col gap-1.5 text-small tabular-nums">
                    {[...registration.results].reverse().map((result) => (
                      <li
                        key={result.referenceNo}
                        className="flex flex-wrap gap-x-2"
                      >
                        <span className="text-muted">
                          {formatKstDateTime(result.receivedAt)}
                        </span>
                        <span className="font-bold">{result.referenceNo}</span>
                        <span>{formatUnits(result.registeredUnits)}</span>
                        <span
                          className={
                            result.matched ? "text-emerald-700" : "text-up"
                          }
                        >
                          · {result.matched ? "일치" : "불일치"}
                        </span>
                      </li>
                    ))}
                  </ol>
                </Card>
              )}

              {registration.notifications.length > 0 && (
                <Card title="담당자 알림">
                  <ol className="flex flex-col gap-2 text-small">
                    {[...registration.notifications]
                      .reverse()
                      .map((notification, index) => (
                        <li
                          key={`${notification.at}-${index}`}
                          className="rounded-xl bg-[#fff8e6] px-4 py-2.5"
                        >
                          <p className="tabular-nums text-muted">
                            {formatKstDateTime(notification.at)} · 받는 사람{" "}
                            {notification.to}
                          </p>
                          <p className="mt-0.5 text-foreground/85">
                            {notification.message}
                          </p>
                        </li>
                      ))}
                  </ol>
                </Card>
              )}

              <Card
                title={`고객계좌부 투자자별 보유 (${registration.ledger.length}명)`}
              >
                <div className="max-h-[420px] overflow-auto">
                  <table className="w-full text-small">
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
                          보유 수량
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2 text-center font-medium"
                        >
                          반영
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line tabular-nums">
                      {registration.ledger.map((entry) => (
                        <tr key={entry.investorId}>
                          <td className="px-3 py-2">
                            {entry.investorName}{" "}
                            <span className="text-caption text-muted">
                              {entry.investorId}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-medium">
                            {formatUnits(entry.units)}
                          </td>
                          <td className="px-3 py-2 text-center text-caption">
                            {registration.status === "REFLECTED" ? (
                              <span className="font-bold text-emerald-700">
                                반영
                              </span>
                            ) : (
                              <span className="text-muted">
                                {registration.status === "ON_HOLD"
                                  ? "보류"
                                  : "대기"}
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
          {registration && registration.status !== "REFLECTED" && (
            <MockDepositoryPanel applicationId={id} />
          )}
          <Card title="확인 기준">
            <RuleList
              items={[
                "예탁원 전자등록 총량과 고객계좌부 보유 합계, 발행 좌수를 대조합니다.",
                "모두 일치하면 투자자별 보유를 반영합니다.",
                "다르면 보류하고 담당자에게 알립니다. 자동으로 정정하지 않습니다.",
                "투자자별 보유 내역은 증권사 고객계좌부에서 관리합니다.",
              ]}
              assumption="예탁결제원 전자등록·총량관리 연동은 시연 처리입니다."
            />
          </Card>
        </div>
      </div>
    </>
  );
});
