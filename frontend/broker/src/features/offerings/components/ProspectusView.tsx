import { asyncView } from "@/shared/ui/asyncView";
import Link from "@/shared/ui/Link";
import { Card } from "@/shared/ui/Card";
import { RuleList, SavedStamp } from "@/shared/ui/form";
import { minimumConditionsFor } from "../store";
import { loadOffering } from "./loadOffering";
import { MtsPreview } from "./MtsPreview";
import { OfferingHeader } from "./OfferingHeader";
import { ProspectusForm } from "./ProspectusForm";

export const ProspectusView = asyncView(async function ProspectusView({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { offering, phase, prospectusCurrent } = await loadOffering(params);
  const { product, record } = offering;
  const { prospectus, publication } = record;
  const conditions = minimumConditionsFor(product);
  const locked = Boolean(publication);

  return (
    <>
      <OfferingHeader
        offering={offering}
        current="prospectus"
        phase={phase}
        prospectusCurrent={prospectusCurrent}
      />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          {prospectus && (
            <div className="flex justify-end">
              <SavedStamp
                label="등록"
                updatedBy={prospectus.registeredBy}
                updatedAt={prospectus.registeredAt}
              />
            </div>
          )}
          {prospectus && !prospectusCurrent && (
            <p
              role="alert"
              className="rounded-xl bg-[#fdecee] px-4 py-3 text-body font-medium text-up"
            >
              등록 후 발행 조건이 바뀌어 최소 성립 조건 고지문이 달라졌습니다.
              다시 등록해야 공개할 수 있습니다.
            </p>
          )}
          {locked && (
            <p className="rounded-xl bg-[#fff8e6] px-4 py-3 text-small text-[#8a5a00]">
              공개 예약된 상품은 투자설명서를 수정할 수 없습니다. 수정하려면
              상품 공개 화면에서 예약을 취소해 주세요.
            </p>
          )}

          <Card title="최소 성립 조건 고지문">
            {conditions ? (
              <>
                <ul className="flex list-disc flex-col gap-1.5 pl-5 text-body text-foreground/85">
                  {conditions.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <p className="mt-3 text-caption text-muted">
                  발행 조건과 공동사업 구조로 자동 작성됩니다. 청약 전 화면에
                  반드시 표시됩니다.
                </p>
              </>
            ) : (
              <p className="text-small text-muted">
                발행 조건과 공동사업 구조를 확정하면 자동으로 만들어집니다.{" "}
                <Link
                  href={`/products/${product.application.id}`}
                  className="font-bold text-accent underline-offset-4 hover:underline"
                >
                  상품 설정으로 이동
                </Link>
              </p>
            )}
          </Card>

          <ProspectusForm
            applicationId={product.application.id}
            initial={prospectus}
            defaultSummary={product.application.project.summary}
            locked={locked}
            canRegister={Boolean(conditions)}
          />
        </div>

        <div className="flex flex-col gap-5 xl:sticky xl:top-[90px]">
          {prospectus ? (
            <MtsPreview
              product={product}
              prospectus={prospectus}
              publication={publication}
              phase={phase}
            />
          ) : (
            <Card title="MTS 상품 상세 미리보기">
              <p className="text-small text-muted">
                투자설명서를 등록하면 MTS에 노출될 화면을 미리 볼 수 있습니다.
              </p>
            </Card>
          )}
          <Card title="등록 기준">
            <RuleList
              items={[
                "상품 상세, 위험 고지문, 투자설명서 파일이 모두 있어야 등록됩니다.",
                "최소 성립 비율, 미달 시 취소, 부분 발행 조건을 청약 전에 반드시 고지합니다.",
                "등록 내용은 공개 후 MTS 상품 상세에 표시됩니다.",
              ]}
            />
          </Card>
        </div>
      </div>
    </>
  );
});
