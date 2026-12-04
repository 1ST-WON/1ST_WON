import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { notFound } from "@/shared/lib/navigation";
import { formatKstDate } from "@/shared/lib/datetime";
import { formatEok, formatWon } from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { IP_VALUATION_METHOD_LABELS } from "@/features/applications/types";

import { RuleList, SavedStamp } from "@/shared/ui/form";
import { ProductHeader } from "./ProductHeader";
import { TermsForm } from "./TermsForm";

export const TermsView = asyncView(async function TermsView({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await read<typeof import("../store").getProduct>(
    "features/products/store/getProduct",
    id,
  );
  if (!product) notFound();

  const { application, settings } = product;
  const { offer, ipValuation } = application;
  const ipApproved = ipValuation.status === "APPROVED";
  const terms = settings.terms;
  const proposal = {
    totalAmountWon: offer.targetAmountWon,
    unitPriceWon: offer.unitPriceWon,
    minSuccessRatePercent: offer.minSuccessRatePercent,
  };

  return (
    <>
      <ProductHeader product={product} current="terms" />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          {terms && (
            <div className="flex justify-end">
              <SavedStamp
                label="확정"
                updatedBy={terms.updatedBy}
                updatedAt={terms.updatedAt}
              />
            </div>
          )}
          {!ipApproved && (
            <p
              role="alert"
              className="rounded-xl bg-[#fdecee] px-4 py-3 text-body font-medium text-up"
            >
              승인된 IP 가치평가 결과가 없어 발행 조건을 설정할 수 없습니다.
            </p>
          )}
          <TermsForm
            applicationId={application.id}
            proposal={proposal}
            initial={terms ?? proposal}
            locked={!ipApproved || Boolean(settings.lockedReason)}
            confirmed={Boolean(terms)}
          />
        </div>

        <div className="flex flex-col gap-5 xl:sticky xl:top-[90px]">
          <Card title="승인된 IP 가치평가 (참고)">
            {ipApproved && ipValuation.amountWon ? (
              <dl className="flex flex-col gap-2 text-small">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">평가금액</dt>
                  <dd className="font-bold tabular-nums">
                    {formatWon(ipValuation.amountWon)}
                    <span className="ml-1 font-normal text-muted">
                      ({formatEok(ipValuation.amountWon)})
                    </span>
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">평가기관</dt>
                  <dd className="font-medium">{ipValuation.evaluator}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">평가일 · 방법</dt>
                  <dd className="font-medium tabular-nums">
                    {ipValuation.evaluatedOn} ·{" "}
                    {ipValuation.method &&
                      IP_VALUATION_METHOD_LABELS[ipValuation.method]}
                  </dd>
                </div>
                {ipValuation.reviewedBy && ipValuation.reviewedAt && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">승인</dt>
                    <dd className="font-medium tabular-nums">
                      {ipValuation.reviewedBy} ·{" "}
                      {formatKstDate(ipValuation.reviewedAt)}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-small text-muted">
                승인된 평가 결과가 없습니다.
              </p>
            )}
            <p className="mt-3 text-caption text-muted">
              평가금액은 검토용 참고 데이터입니다. 모집총액을 평가금액으로 자동
              확정하지 않습니다.
            </p>
          </Card>

          <Card title="확정 기준">
            <RuleList
              items={[
                "모집총액 = 모집 좌수 × 1좌 금액이어야 합니다.",
                "모집총액·1좌 금액·최소 성립 비율은 기업 제안값과 같아야 합니다.",
                "조정이 필요하면 기업에 보완 요청(SEC-010) 후 재제안을 받습니다.",
                "최소 성립 비율은 시연 정책에 따라 100%로 고정입니다.",
                "최소 성립 좌수 = 모집 좌수 × 최소 성립 비율(올림)",
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
});

export function ProductViewSkeleton() {
  return (
    <>
      <div className="h-[76px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-14 animate-pulse rounded-2xl bg-white/60" />
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="h-[460px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
        <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      </div>
    </>
  );
}
