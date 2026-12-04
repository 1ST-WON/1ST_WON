import { asyncView } from "@/shared/ui/asyncView";
import Link from "@/shared/ui/Link";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { formatBp } from "@/shared/lib/percent";
import { Card } from "@/shared/ui/Card";
import { RuleList } from "@/shared/ui/form";
import { isProductReady } from "@/features/products/store";
import { FILING_STATUS_LABELS, type FilingStatus } from "../types";
import { FilingDraftForm } from "./FilingDraftForm";
import { loadOffering } from "./loadOffering";
import { MockRegulatorPanel } from "./MockRegulatorPanel";
import { OfferingHeader } from "./OfferingHeader";

const STEPS: Array<{ status: FilingStatus; label: string }> = [
  { status: "DRAFT", label: "작성" },
  { status: "SUBMITTED", label: "제출" },
  { status: "ACCEPTED", label: "수리" },
  { status: "EFFECTIVE", label: "효력 발생" },
];

const STEP_INDEX: Record<FilingStatus, number> = {
  DRAFT: 0,
  CORRECTION_REQUESTED: 0,
  SUBMITTED: 1,
  ACCEPTED: 2,
  EFFECTIVE: 3,
};

export const FilingView = asyncView(async function FilingView({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { offering, phase, prospectusCurrent } = await loadOffering(params);
  const { product, record } = offering;
  const { filing } = record;
  const { terms, structure, subscriptionLimit } = product.settings;
  const editable =
    filing.status === "DRAFT" || filing.status === "CORRECTION_REQUESTED";
  const stepIndex = STEP_INDEX[filing.status];
  const stepTimes: Partial<Record<FilingStatus, string>> = {
    SUBMITTED: filing.submittedAt,
    ACCEPTED: filing.acceptedAt,
    EFFECTIVE: filing.effectiveAt,
  };

  return (
    <>
      <OfferingHeader
        offering={offering}
        current="filing"
        phase={phase}
        prospectusCurrent={prospectusCurrent}
      />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card
            title="신고 진행 상태"
            action={
              filing.receiptNo && (
                <span className="text-small text-muted">
                  접수번호{" "}
                  <span className="font-bold tabular-nums text-foreground">
                    {filing.receiptNo}
                  </span>
                </span>
              )
            }
          >
            <ol className="grid grid-cols-4 gap-2">
              {STEPS.map((step, index) => {
                const done =
                  index < stepIndex ||
                  (index === stepIndex && filing.status === "EFFECTIVE");
                const active =
                  index === stepIndex && filing.status !== "EFFECTIVE";
                const time = stepTimes[step.status];
                return (
                  <li
                    key={step.status}
                    aria-current={active ? "step" : undefined}
                    className={`rounded-xl border px-3 py-3 text-center ${
                      done
                        ? "border-emerald-200 bg-emerald-50"
                        : active
                          ? "border-accent bg-brand-soft"
                          : "border-line bg-white"
                    }`}
                  >
                    <p
                      className={`text-body font-bold ${done ? "text-emerald-700" : active ? "text-accent" : "text-foreground/50"}`}
                    >
                      {done && "✓ "}
                      {step.label}
                    </p>
                    <p className="mt-0.5 text-caption tabular-nums text-muted">
                      {time && index <= stepIndex
                        ? formatKstDateTime(time)
                        : "—"}
                    </p>
                  </li>
                );
              })}
            </ol>

            {filing.status === "CORRECTION_REQUESTED" &&
              filing.correctionReason && (
                <div className="mt-4 rounded-xl bg-[#fdecee] px-4 py-3">
                  <p className="text-body font-bold text-up">
                    정정 요구를 받았습니다.
                  </p>
                  <p className="mt-1 text-small text-foreground/85">
                    사유: {filing.correctionReason}
                  </p>
                  <p className="mt-1 text-small text-foreground/70">
                    상품 설정 잠금이 풀렸습니다. 필요한 내용을 고친 뒤 정정
                    신고서를 제출해 주세요.
                  </p>
                </div>
              )}

            {filing.events.length > 0 && (
              <ol className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-small">
                {[...filing.events].reverse().map((event, index) => (
                  <li
                    key={`${event.at}-${index}`}
                    className="flex flex-wrap gap-x-2"
                  >
                    <span className="tabular-nums text-muted">
                      {formatKstDateTime(event.at)}
                    </span>
                    <span className="font-bold">
                      {FILING_STATUS_LABELS[event.status]}
                    </span>
                    <span className="text-muted">· {event.actor}</span>
                    {event.note && (
                      <span className="text-foreground/80">· {event.note}</span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>

          {editable && (
            <FilingDraftForm
              applicationId={product.application.id}
              memo={filing.memo}
              document={filing.document}
              productReady={isProductReady(product.settings)}
              correction={filing.status === "CORRECTION_REQUESTED"}
            />
          )}

          <Card
            title="신고서 기재 발행 조건"
            action={
              <Link
                href={`/products/${product.application.id}`}
                className="text-small font-bold text-accent underline-offset-4 hover:underline"
              >
                상품 설정 보기
              </Link>
            }
          >
            <dl className="grid gap-x-6 gap-y-3 text-small sm:grid-cols-2">
              {[
                ["모집총액", terms ? formatWon(terms.totalAmountWon) : null],
                [
                  "1좌 금액 · 모집 좌수",
                  terms
                    ? `${formatWon(terms.unitPriceWon)} · ${formatUnits(terms.units)}`
                    : null,
                ],
                [
                  "최소 성립",
                  terms
                    ? `${terms.minSuccessRatePercent}% · ${formatUnits(terms.minUnits)}`
                    : null,
                ],
                [
                  "수익배분 (기업 / 투자자)",
                  structure
                    ? `${formatBp(structure.companyShareBp)} / ${formatBp(structure.investorShareBp)}`
                    : null,
                ],
                [
                  "1인당 청약한도",
                  subscriptionLimit
                    ? formatWon(subscriptionLimit.perInvestorLimitWon)
                    : null,
                ],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-3 border-b border-line pb-2"
                >
                  <dt className="text-muted">{label}</dt>
                  <dd
                    className={`font-bold tabular-nums ${value ? "" : "text-up"}`}
                  >
                    {value ?? "미설정"}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>

        <div className="flex flex-col gap-5 xl:sticky xl:top-[90px]">
          {(filing.status === "SUBMITTED" || filing.status === "ACCEPTED") && (
            <MockRegulatorPanel
              applicationId={product.application.id}
              status={filing.status}
            />
          )}
          <Card title="처리 기준">
            <RuleList
              items={[
                "상품 설정을 모두 마치고 신고서 파일을 첨부해야 제출할 수 있습니다.",
                "제출하면 상품 설정이 잠기고, 정정 요구를 받으면 다시 풀립니다.",
                "작성 → 제출 → 수리 → 효력 발생 순서로 진행됩니다.",
                "효력이 발생해야 상품을 공개할 수 있습니다.",
              ]}
              assumption="금융위원회 연동은 시연 처리입니다. 실제 신고서 서식과 제출 방식은 확인이 필요합니다."
            />
          </Card>
        </div>
      </div>
    </>
  );
});
