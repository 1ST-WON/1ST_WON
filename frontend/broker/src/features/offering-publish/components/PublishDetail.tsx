import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { eokWonLabel, fundUsePlanOf } from "@/features/applications/metrics";
import { typeOf } from "@/features/contracts/store";

import { MtsPreview } from "@/features/offerings/components/MtsPreview";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { formatBp } from "@/shared/lib/percent";
import { SETTLEMENT_CYCLE_LABELS } from "@/features/products/types";
import { type PublishRow } from "../store";
import { PublishDetailClient, type PublishView } from "./PublishDetailClient";

const PRIVATE_ITEMS = [
  "증빙 원본 서류",
  "사업자등록번호",
  "대표자 개인정보",
  "심사 담당자 내부 의견",
];
async function buildView(row: PublishRow): Promise<PublishView> {
  const { offering, phase, productNo } = row;
  const { product, record } = offering;
  const { application, settings } = product;
  const { terms, structure, subscriptionLimit } = settings;
  const draft = await read<
    typeof import("@/features/offering-terms/store").draftOf
  >("features/offering-terms/store/draftOf", application.id);
  const { prospectus, publication } = record;

  const investorShare = structure ? formatBp(structure.investorShareBp) : "-";
  const companyShare = structure ? formatBp(structure.companyShareBp) : "-";
  const shareLabel = structure
    ? `기업 ${companyShare} / 투자자 ${investorShare}`
    : "-";
  const units = terms ? formatUnits(terms.units) : "-";
  const fundUse = fundUsePlanOf(application)
    .map((item) => `${item.label} ${item.percent}%`)
    .join(" · ");

  return {
    productNo,
    title: application.project.title,
    phase,
    basic: [
      ["상품명", application.project.title],
      ["기업명", application.company.name],
      ["증권 유형", typeOf(application)],
      ["공모 모집금액", eokWonLabel(application.offer.targetAmountWon)],
      ["1좌 금액", formatWon(application.offer.unitPriceWon)],
      ["총 모집 좌수", units],
    ],
    version: record.version,
    summaryRows: [
      ["기업명", application.company.name],
      ["공모금액", eokWonLabel(application.offer.targetAmountWon)],
      [
        "청약 기간",
        await read<typeof import("../store").periodLabelOf>(
          "features/offering-publish/store/periodLabelOf",
          offering,
        ),
      ],
      ["수익배분 구조", shareLabel],
    ],
    prospectus: prospectus
      ? {
          summary: prospectus.summary,
          riskNotice: prospectus.riskNotice,
          minimumConditions: prospectus.minimumConditions,
          docName: "투자설명서.pdf",
          docUrl: prospectus.document?.url,
          registeredBy: prospectus.registeredBy,
          registeredAt: formatKstDateTime(prospectus.registeredAt),
        }
      : null,
    rightRows: [
      ["청약 대상", "개인 일반투자자 (법인 투자자 제외)"],
      [
        "1인 청약한도",
        subscriptionLimit
          ? formatWon(subscriptionLimit.perInvestorLimitWon)
          : "-",
      ],
      ["수익배분 구조", shareLabel],
      [
        "정산 주기",
        structure ? SETTLEMENT_CYCLE_LABELS[structure.settlementCycle] : "-",
      ],
      ["투자자 권리", "사업 수익 배분, 주요 사업 진행 현황 보고"],
    ],
    publicRows: [
      [
        "기업명·업종",
        `${application.company.name} · ${application.company.industry}`,
      ],
      ["사업명", application.project.title],
      ["사업 내용", application.project.summary],
      [
        "모집금액",
        `${eokWonLabel(application.offer.targetAmountWon)} (${units})`,
      ],
      ["자금 사용계획", fundUse],
      ["예상 매출·비용", "추정치 · 사업계획서 기준 (확정 수치 아님)"],
    ],
    privateItems: PRIVATE_ITEMS,
    schedule: publication
      ? {
          openAt: formatKstDateTime(publication.openAt),
          closeAt: formatKstDateTime(publication.closeAt),
          scheduledBy: publication.scheduledBy,
          scheduledAt: formatKstDateTime(publication.scheduledAt),
        }
      : null,
    plannedPeriod:
      draft?.offerFrom && draft.offerTo
        ? `${draft.offerFrom} ~ ${draft.offerTo}`
        : "-",
    defaults: {
      summary: prospectus?.summary ?? application.project.summary,
      riskNotice: prospectus?.riskNotice ?? "",
      openLocal: draft?.offerFrom ? `${draft.offerFrom}T09:00` : "",
      closeLocal: draft?.offerTo ? `${draft.offerTo}T18:00` : "",
    },
    history: [
      prospectus && {
        at: prospectus.registeredAt,
        actor: prospectus.registeredBy,
        action: "투자설명서 등록",
        note: prospectus.document?.name,
      },
      publication && {
        at: publication.scheduledAt,
        actor: publication.scheduledBy,
        action: "상품 공개",
        note: `청약 ${formatKstDateTime(publication.openAt)} ~ ${formatKstDateTime(publication.closeAt)}`,
      },
    ].filter((entry) => entry !== undefined && entry !== null),
  };
}

export const PublishDetail = asyncView(async function PublishDetail({
  row,
}: {
  row: PublishRow;
}) {
  const view = await buildView(row);
  const { prospectus, publication } = row.offering.record;
  const preview = prospectus ? (
    <MtsPreview
      product={row.offering.product}
      prospectus={prospectus}
      publication={publication}
      phase={row.phase}
    />
  ) : null;
  // 저장·공개 처리로 이력이 바뀌면 입력 상태를 서버 값으로 다시 맞춘다.
  return (
    <PublishDetailClient
      key={`${view.productNo}-${view.history.length}-${row.phase}`}
      view={view}
      preview={preview}
    />
  );
});
