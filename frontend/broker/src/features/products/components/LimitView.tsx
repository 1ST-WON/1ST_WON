import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { notFound } from "@/shared/lib/navigation";
import { formatWon } from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { exampleSubscriptionLimit } from "../rules";

import { RuleList, SavedStamp } from "@/shared/ui/form";
import { LimitForm } from "./LimitForm";
import { ProductHeader } from "./ProductHeader";
import { SubscriptionChecker } from "./SubscriptionChecker";

export const LimitView = asyncView(async function LimitView({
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
  const { terms, subscriptionLimit } = settings;

  return (
    <>
      <ProductHeader product={product} current="limit" />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          {subscriptionLimit && (
            <div className="flex justify-end">
              <SavedStamp
                label={`저장 ${formatWon(subscriptionLimit.perInvestorLimitWon)}`}
                updatedBy={subscriptionLimit.updatedBy}
                updatedAt={subscriptionLimit.updatedAt}
              />
            </div>
          )}
          {terms ? (
            <LimitForm
              applicationId={application.id}
              totalAmountWon={terms.totalAmountWon}
              unitPriceWon={terms.unitPriceWon}
              exampleLimitWon={exampleSubscriptionLimit(terms.totalAmountWon)}
              initial={subscriptionLimit}
              locked={Boolean(settings.lockedReason)}
            />
          ) : (
            <Card>
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <p className="text-lead font-bold">
                  발행 조건을 먼저 확정해 주세요.
                </p>
                <p className="text-body text-muted">
                  청약한도는 모집총액과 1좌 금액을 기준으로 검증합니다.
                </p>
                <Link
                  href={`/products/${application.id}`}
                  className="mt-1 flex h-11 items-center rounded-xl bg-accent px-6 text-body font-bold text-white transition hover:brightness-95"
                >
                  발행 조건으로 이동
                </Link>
              </div>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-5 xl:sticky xl:top-[90px]">
          {terms && <SubscriptionChecker applicationId={application.id} />}
          <Card title="설정 기준">
            <RuleList
              items={[
                "한도는 확정 규제로 고정하지 않고 상품별 설정값으로 관리합니다.",
                "청약 입력 단계에서 거절하고, 접수 시 서버에서 다시 검증합니다.",
                "기존 청약을 합쳐 한도를 넘으면 거절합니다.",
                "청약 대상은 개인 일반투자자이며 법인은 청약할 수 없습니다.",
              ]}
              assumption="'3,000만 원과 발행금액 5% 중 작은 금액'은 비금전신탁수익증권 모범규준의 표준 예시입니다. 투자계약증권 적용 여부는 확인이 필요합니다."
            />
          </Card>
        </div>
      </div>
    </>
  );
});
