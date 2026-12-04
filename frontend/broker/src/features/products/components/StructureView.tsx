import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { notFound } from "@/shared/lib/navigation";
import { Card } from "@/shared/ui/Card";

import { RuleList, SavedStamp } from "@/shared/ui/form";
import { PartialSuccessSimulator } from "./PartialSuccessSimulator";
import { ProductHeader } from "./ProductHeader";
import { StructureForm } from "./StructureForm";

export const StructureView = asyncView(async function StructureView({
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
  const { structure, terms } = settings;

  return (
    <>
      <ProductHeader product={product} current="structure" />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          {structure && (
            <div className="flex justify-end">
              <SavedStamp
                label="저장"
                updatedBy={structure.updatedBy}
                updatedAt={structure.updatedAt}
              />
            </div>
          )}
          <StructureForm
            applicationId={application.id}
            companyName={application.company.name}
            initial={structure}
            locked={Boolean(settings.lockedReason)}
          />
        </div>

        <div className="flex flex-col gap-5 xl:sticky xl:top-[90px]">
          {structure && terms ? (
            <PartialSuccessSimulator
              units={terms.units}
              minUnits={terms.minUnits}
              investorShareBp={structure.investorShareBp}
              companyShareBp={structure.companyShareBp}
            />
          ) : (
            <Card title="부분 성립 시 배분 비율">
              <p className="text-small text-muted">
                {terms
                  ? "공동사업 구조를 저장하면"
                  : "발행 조건과 공동사업 구조를 저장하면"}{" "}
                실제 발행 좌수에 따른 배분 비율을 미리 볼 수 있습니다.
              </p>
              {!terms && (
                <Link
                  href={`/products/${application.id}`}
                  className="mt-3 inline-flex rounded-lg border border-line px-3 py-1.5 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
                >
                  발행 조건 확정하러 가기
                </Link>
              )}
            </Card>
          )}

          <Card title="등록 기준">
            <RuleList
              items={[
                "기업 몫 + 투자자 몫 = 100%여야 저장됩니다.",
                "지분율이 아닌 수익배분 비율로 정의합니다.",
                "부분 성립 시 투자자 몫은 실제 발행 좌수에 비례해 줄고, 나머지는 기업 몫입니다.",
                "투자계약증권 요건(공동사업·손익 귀속)을 확인해야 합니다.",
              ]}
              assumption="수익배분 기준·정산 주기 선택지는 가정입니다(사업 계약 확인 필요)."
            />
          </Card>
        </div>
      </div>
    </>
  );
});
