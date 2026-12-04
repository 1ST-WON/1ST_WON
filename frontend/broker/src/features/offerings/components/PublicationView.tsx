import { asyncView } from "@/shared/ui/asyncView";
import Link from "@/shared/ui/Link";
import {
  formatRemaining,
  isoToKstLocalInput,
  kstDateKey,
} from "@/shared/lib/datetime";
import { Card } from "@/shared/ui/Card";
import { RuleList } from "@/shared/ui/form";
import { publicationConditions } from "../store";
import type { PublicationConditionKey } from "../types";
import { DueDiligenceForm } from "./DueDiligenceForm";
import { loadOffering } from "./loadOffering";
import { OfferingHeader } from "./OfferingHeader";
import { PublicationForm } from "./PublicationForm";

function conditionHref(
  key: PublicationConditionKey,
  id: string,
): string | null {
  switch (key) {
    case "filing":
      return `/offerings/${id}`;
    case "ip-valuation":
      return `/applications/${id}/ip-valuation`;
    case "product":
      return `/products/${id}`;
    case "prospectus":
      return `/offerings/${id}/prospectus`;
    case "due-diligence":
      return null;
  }
}

export const PublicationView = asyncView(async function PublicationView({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { offering, now, phase, prospectusCurrent } =
    await loadOffering(params);
  const { product, record } = offering;
  const id = product.application.id;
  const conditions = publicationConditions(offering);
  const allMet = conditions.every((condition) => condition.met);
  const { publication, dueDiligence } = record;

  return (
    <>
      <OfferingHeader
        offering={offering}
        current="publication"
        phase={phase}
        prospectusCurrent={prospectusCurrent}
      />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card
            title="공개 조건"
            action={
              <span
                className={`text-small font-bold tabular-nums ${allMet ? "text-emerald-700" : "text-up"}`}
              >
                {conditions.filter((condition) => condition.met).length} /{" "}
                {conditions.length} 충족
              </span>
            }
          >
            <ul className="flex flex-col gap-2">
              {conditions.map((condition) => {
                const href = conditionHref(condition.key, id);
                return (
                  <li
                    key={condition.key}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 ${
                      condition.met ? "bg-emerald-50" : "bg-[#fdf3f4]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption font-bold text-white ${
                        condition.met ? "bg-emerald-500" : "bg-up"
                      }`}
                    >
                      {condition.met ? "✓" : "!"}
                    </span>
                    {href ? (
                      <Link
                        href={href}
                        className="flex-1 text-body font-medium underline decoration-line underline-offset-4 transition hover:text-accent hover:decoration-accent"
                      >
                        {condition.label}
                      </Link>
                    ) : (
                      <span className="flex-1 text-body font-medium">
                        {condition.label}
                      </span>
                    )}
                    <span
                      className={`text-small ${condition.met ? "text-emerald-700" : "text-up"}`}
                    >
                      {condition.detail}
                      <span className="sr-only">
                        {condition.met ? " (충족)" : " (미충족)"}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          <PublicationForm
            applicationId={id}
            phase={phase}
            allMet={allMet}
            minLocal={isoToKstLocalInput(now)}
            scheduled={
              publication && {
                openLocal: isoToKstLocalInput(publication.openAt),
                closeLocal: isoToKstLocalInput(publication.closeAt),
                remaining:
                  phase === "SCHEDULED"
                    ? formatRemaining(now, publication.openAt)
                    : undefined,
                scheduledBy: publication.scheduledBy,
              }
            }
          />

          <DueDiligenceForm
            applicationId={id}
            today={kstDateKey(now)}
            initial={dueDiligence}
            locked={Boolean(publication)}
          />
        </div>

        <div className="flex flex-col gap-5 xl:sticky xl:top-[90px]">
          <Card title="공개 기준">
            <RuleList
              items={[
                "효력 발생, 평가 승인, 상품 설정 확정, 투자설명서 등록, 실사 기록 완료를 모두 충족해야 공개할 수 있습니다.",
                "하나라도 미충족이면 서버가 공개를 거부합니다.",
                "공개 예약 후 지정한 개시 일시가 되면 MTS에서 청약할 수 있습니다.",
                "개시 전에만 예약을 취소할 수 있고, 예약 중에는 투자설명서와 실사 기록을 수정할 수 없습니다.",
              ]}
              assumption="실사 기록의 항목과 '이상 없음'이어야 공개 가능한 기준은 가정입니다(내부 실사 규정 확인 필요)."
            />
          </Card>
          <Card title="MTS 연동">
            <p className="text-small text-muted">
              공개 예약된 상품은 MTS가 아래 주소로 상품 상세와 청약 가능 여부를
              조회합니다.
            </p>
            <code className="mt-2 block break-all rounded-lg bg-[#f1f5fb] px-3 py-2 text-caption">
              GET /api/v1/products/{id}
            </code>
          </Card>
        </div>
      </div>
    </>
  );
});
