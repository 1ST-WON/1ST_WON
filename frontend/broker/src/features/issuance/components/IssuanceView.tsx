import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon, sumWon } from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { RuleList } from "@/shared/ui/form";
import { loadOffering } from "@/features/offerings/components/loadOffering";
import { OfferingHeader } from "@/features/offerings/components/OfferingHeader";
import { issuanceReadiness, latestRequest } from "../store";
import { ISSUANCE_STATUS_LABELS, type IssuanceRequestStatus } from "../types";
import { IssuanceRequestButton } from "./IssuanceRequestButton";
import { MockKostoPanel } from "./MockAgencyPanel";

const statusTone: Record<IssuanceRequestStatus, string> = {
  RECEIVED: "bg-brand-soft text-accent",
  PROCESSING: "bg-[#fff8e6] text-[#8a5a00]",
  COMPLETED: "bg-emerald-50 text-emerald-700",
  FAILED: "bg-[#fdecee] text-up",
};

export const IssuanceView = asyncView(async function IssuanceView({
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
  const readiness = issuance
    ? issuanceReadiness(issuance)
    : { ready: false, reason: "공개된 상품이 아닙니다." };
  const allocation = issuance?.listing.book.allocation;
  const requests = issuance?.record.requests ?? [];
  const latest = issuance ? latestRequest(issuance.record) : undefined;
  const canRequest = readiness.ready && (!latest || latest.status === "FAILED");

  return (
    <>
      <OfferingHeader
        offering={offering}
        current="issuance"
        phase={phase}
        prospectusCurrent={prospectusCurrent}
      />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          {!readiness.ready ? (
            <Card>
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <p className="text-lead font-bold">{readiness.reason}</p>
                <p className="text-body text-muted">
                  배정이 확정되고 모집이 성립하면 발행을 요청할 수 있습니다.
                </p>
                {issuance && (
                  <Link
                    href={`/subscriptions/${id}/allocation`}
                    className="mt-1 flex h-11 items-center rounded-xl bg-accent px-6 text-body font-bold text-white transition hover:brightness-95"
                  >
                    배정 화면으로 이동
                  </Link>
                )}
              </div>
            </Card>
          ) : (
            <Card title="발행 요청 내용">
              <dl className="grid gap-3 sm:grid-cols-3">
                {[
                  [
                    "발행 좌수 (배정 합계)",
                    allocation ? formatUnits(allocation.issuedUnits) : "—",
                  ],
                  [
                    "납입 총액",
                    allocation
                      ? formatWon(
                          sumWon(allocation.rows.map((row) => row.paymentWon)),
                        )
                      : "—",
                  ],
                  ["납입 상태", "완료 (증거금에서 차감)"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-xl bg-[#f1f5fb] px-4 py-3"
                  >
                    <dt className="text-small text-muted">{label}</dt>
                    <dd className="mt-1 text-lead font-bold tabular-nums">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              {canRequest && (
                <div className="mt-4 flex justify-end border-t border-line pt-4">
                  <IssuanceRequestButton
                    applicationId={id}
                    label={
                      latest?.status === "FAILED"
                        ? "KoSTO에 다시 요청"
                        : "KoSTO에 발행 요청"
                    }
                  />
                </div>
              )}
              {latest?.status === "FAILED" && (
                <p className="mt-3 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up">
                  마지막 요청이 실패했습니다({latest.failureReason}). 원인을
                  확인한 뒤 다시 요청해 주세요.
                </p>
              )}
            </Card>
          )}

          {requests.length > 0 && (
            <Card title="요청 이력">
              <ol className="flex flex-col gap-3">
                {[...requests].reverse().map((request) => (
                  <li
                    key={request.requestId}
                    className="rounded-xl border border-line px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold tabular-nums">
                        {request.requestId}
                        <span className="ml-2 text-small font-normal text-muted">
                          {formatUnits(request.units)}
                        </span>
                      </p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-caption font-bold ${statusTone[request.status]}`}
                      >
                        {ISSUANCE_STATUS_LABELS[request.status]}
                      </span>
                    </div>
                    <ol className="mt-2 flex flex-col gap-1 text-small">
                      {request.events.map((event, index) => (
                        <li
                          key={`${event.at}-${index}`}
                          className="flex flex-wrap gap-x-2"
                        >
                          <span className="tabular-nums text-muted">
                            {formatKstDateTime(event.at)}
                          </span>
                          <span className="font-bold">
                            {ISSUANCE_STATUS_LABELS[event.status]}
                          </span>
                          <span className="text-muted">· {event.actor}</span>
                          {event.note && (
                            <span className="text-foreground/80">
                              · {event.note}
                            </span>
                          )}
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-5 xl:sticky xl:top-[90px]">
          {latest &&
            (latest.status === "RECEIVED" ||
              latest.status === "PROCESSING") && (
              <MockKostoPanel applicationId={id} status={latest.status} />
            )}
          {latest?.status === "COMPLETED" && (
            <Card title="다음 단계">
              <Link
                href={`/offerings/${id}/registration`}
                className="block rounded-xl border border-line px-4 py-3 text-small font-bold transition hover:border-accent hover:text-accent"
              >
                전자등록·보유 반영 확인 →
              </Link>
            </Card>
          )}
          <Card title="처리 기준">
            <RuleList
              items={[
                "배정 확정 후 배정 합계 좌수만큼 발행을 요청합니다.",
                "증거금이 100%이므로 배정 확정 시 증거금에서 차감해 납입 완료로 봅니다.",
                "요청 상태는 접수 · 처리 중 · 완료 · 실패로 기록합니다.",
                "같은 요청은 한 번만 처리하며, 실패한 경우에만 담당자가 다시 요청합니다.",
              ]}
              assumption="KoSTO 연동은 시연 처리입니다."
            />
          </Card>
        </div>
      </div>
    </>
  );
});
