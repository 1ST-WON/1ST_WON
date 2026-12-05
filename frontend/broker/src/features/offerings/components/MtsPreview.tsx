import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatEok, formatUnits, formatWon } from "@/shared/lib/money";
import { formatBp } from "@/shared/lib/percent";
import type { Product } from "@/features/products/store";
import type { Prospectus, Publication, PublicationPhase } from "../types";

interface MtsPreviewProps {
  product: Product;
  prospectus: Prospectus;
  publication?: Publication;
  phase: PublicationPhase;
}

/** MTS 상품 상세 → 청약 전 확인 화면 미리보기. 노출 내용은 /api/v1/products/{id}와 같다. */
export function MtsPreview({
  product,
  prospectus,
  publication,
  phase,
}: MtsPreviewProps) {
  const { application, settings } = product;
  const { terms, structure } = settings;

  return (
    <figure className="mx-auto w-full max-w-[310px]">
      <div className="relative rounded-[2.4rem] border-[3px] border-[#2b3345] bg-[#11151f] p-[7px] shadow-[0_18px_40px_rgb(18_63_109/0.3),inset_0_0_0_1.5px_#4a5368]">
        <span
          aria-hidden="true"
          className="absolute -left-[5px] top-24 h-10 w-[3px] rounded-l bg-[#2b3345]"
        />
        <span
          aria-hidden="true"
          className="absolute -right-[5px] top-20 h-14 w-[3px] rounded-r bg-[#2b3345]"
        />
        <div className="relative h-[520px] overflow-y-auto rounded-[1.9rem] bg-white px-3 pb-4 pt-8">
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-2 h-4 w-16 -translate-x-1/2 rounded-full bg-[#11151f]"
          />
          <div className="flex flex-col gap-3">
            <img
              src="/images/mts/preview-banner.png"
              alt={application.project.title}
              className="aspect-[2/1] w-full rounded-2xl object-cover"
            />

            <div className="px-1">
              <p className="text-caption text-muted">
                {application.company.name}
              </p>
              <p className="mt-0.5 text-lead font-bold leading-snug">
                {application.project.title}
              </p>
              <p className="mt-1.5 inline-flex rounded-full bg-[#eef1f8] px-2 py-0.5 text-caption text-muted">
                투자계약증권
              </p>
            </div>

            <div className="flex flex-col gap-3 text-small">
              {terms && (
                <dl className="grid grid-cols-2 gap-2 rounded-2xl bg-[#f3f5fb] p-3">
                  <div>
                    <dt className="text-caption text-muted">모집총액</dt>
                    <dd className="font-bold tabular-nums">
                      {formatEok(terms.totalAmountWon)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">1좌 금액</dt>
                    <dd className="font-bold tabular-nums">
                      {formatWon(terms.unitPriceWon)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">투자자 수익배분</dt>
                    <dd className="font-bold tabular-nums">
                      {structure ? formatBp(structure.investorShareBp) : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">모집 좌수</dt>
                    <dd className="font-bold tabular-nums">
                      {formatUnits(terms.units)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-caption text-muted">청약 기간</dt>
                    <dd className="font-bold tabular-nums">
                      {publication
                        ? `${formatKstDateTime(publication.openAt)} ~ ${formatKstDateTime(publication.closeAt)}`
                        : "공개 전"}
                    </dd>
                  </div>
                </dl>
              )}

              <section className="rounded-2xl bg-[#f3f5fb] p-3">
                <h3 className="font-bold">상품 상세</h3>
                <p className="mt-1 whitespace-pre-line text-foreground/80">
                  {prospectus.summary}
                </p>
              </section>

              <section className="rounded-2xl bg-[#f3f5fb] p-3">
                <h3 className="font-bold">투자 위험 고지</h3>
                <p className="mt-1 whitespace-pre-line text-foreground/80">
                  {prospectus.riskNotice}
                </p>
              </section>

              <section className="rounded-2xl border-2 border-accent bg-white p-3">
                <p className="text-caption font-bold text-accent">
                  청약 전 확인
                </p>
                <h3 className="font-bold">최소 성립 조건</h3>
                <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4 text-foreground/85">
                  {prospectus.minimumConditions.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <p className="mt-2 flex items-center gap-1.5 text-caption text-muted">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3.5 w-3.5 rounded border border-line"
                  />
                  위 내용을 확인했습니다
                </p>
              </section>

              <div
                className={`flex h-11 items-center justify-center rounded-xl text-body font-bold ${
                  phase === "OPEN"
                    ? "bg-accent text-white"
                    : "bg-[#c9d6ea] text-white"
                }`}
              >
                {phase === "OPEN"
                  ? "청약하기"
                  : phase === "CLOSED"
                    ? "청약 마감"
                    : "청약 개시 전"}
              </div>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
