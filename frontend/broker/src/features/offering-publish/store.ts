import { typeOf } from "@/features/contracts/store";
import { confirmedProductNos, draftOf } from "@/features/offering-terms/store";
import {
  OfferingRuleError,
  listOfferings,
  publicationPhase,
  registerProspectus,
  schedulePublication,
  type Offering,
} from "@/features/offerings/store";
import { type PublicationPhase } from "@/features/offerings/types";
import { kstDateKey } from "@/shared/lib/datetime";
import {
  RISK_NOTICE_MAX,
  RISK_NOTICE_MIN,
  STAGES,
  SUMMARY_MAX,
  stageOf,
  type PublishStage,
  type PublishQuery,
} from "./types";

export interface PublishRow {
  productNo: string;
  offering: Offering;
  phase: PublicationPhase;
  stage: PublishStage;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

/** 조건을 확정하고 증권신고 효력이 발생한 상품만 공개 관리 대상이다. */
function allRows(nowIso: string): PublishRow[] {
  const productNos = confirmedProductNos();
  return listOfferings()
    .flatMap((offering): PublishRow[] => {
      const productNo = productNos.get(offering.product.application.id);
      if (!productNo || offering.record.filing.status !== "EFFECTIVE")
        return [];
      const phase = publicationPhase(offering.record, nowIso);
      return [{ productNo, offering, phase, stage: stageOf(phase) }];
    })
    .sort((a, b) => b.productNo.localeCompare(a.productNo));
}

type PublishFilter = Omit<PublishQuery, "stage" | "page" | "size">;

function matches(row: PublishRow, filter: PublishFilter) {
  const { application } = row.offering.product;
  if (!includes(row.productNo, filter.productNo)) return false;
  if (!includes(application.project.title, filter.title)) return false;
  if (!includes(application.company.name, filter.company)) return false;
  if (filter.type && typeOf(application) !== filter.type) return false;
  if (filter.publish && row.stage !== filter.publish) return false;
  if (filter.from || filter.to) {
    const scheduledAt = row.offering.record.publication?.scheduledAt;
    if (!scheduledAt) return false;
    const date = kstDateKey(scheduledAt);
    if (filter.from && date < filter.from) return false;
    if (filter.to && date > filter.to) return false;
  }
  return true;
}

export function searchPublish(
  query: PublishQuery,
  nowIso: string,
): { items: PublishRow[]; totalCount: number } {
  const filtered = allRows(nowIso)
    .filter((row) => matches(row, query))
    .filter((row) => !query.stage || row.stage === query.stage);
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countByStage(
  filter: PublishFilter,
  nowIso: string,
): Record<PublishStage | "ALL", number> {
  const counts = Object.fromEntries(
    [...STAGES, "ALL"].map((key) => [key, 0]),
  ) as Record<PublishStage | "ALL", number>;
  for (const row of allRows(nowIso)) {
    if (!matches(row, filter)) continue;
    counts[row.stage] += 1;
    counts.ALL += 1;
  }
  return counts;
}

export function getPublishRow(
  productNo: string,
  nowIso: string,
): PublishRow | null {
  return allRows(nowIso).find((row) => row.productNo === productNo) ?? null;
}

function mustGetRow(productNo: string, nowIso: string): PublishRow {
  const row = getPublishRow(productNo, nowIso);
  if (!row)
    throw new OfferingRuleError("OFR-404", "공개 관리 대상 상품이 아닙니다.");
  return row;
}

/** 투자설명서의 요약·투자위험 고지를 수정한다. PDF는 증권신고 제출 때 첨부한 파일을 그대로 쓴다. */
export function savePublicInfo(
  productNo: string,
  input: { summary: string; riskNotice: string },
  actor: string,
  nowIso: string,
) {
  const { offering } = mustGetRow(productNo, nowIso);
  const summary = input.summary.trim();
  const riskNotice = input.riskNotice.trim();
  if (summary === "")
    throw new OfferingRuleError("OFR-012", "투자설명서 요약을 입력해 주세요.");
  if (summary.length > SUMMARY_MAX) {
    throw new OfferingRuleError(
      "OFR-012",
      `투자설명서 요약은 ${SUMMARY_MAX}자 이내로 입력해 주세요.`,
    );
  }
  if (riskNotice.length < RISK_NOTICE_MIN) {
    throw new OfferingRuleError(
      "OFR-013",
      `투자위험 고지는 ${RISK_NOTICE_MIN}자 이상 입력해 주세요.`,
    );
  }
  if (riskNotice.length > RISK_NOTICE_MAX) {
    throw new OfferingRuleError(
      "OFR-013",
      `투자위험 고지는 ${RISK_NOTICE_MAX}자 이내로 입력해 주세요.`,
    );
  }
  if (!offering.record.prospectus?.document)
    throw new OfferingRuleError(
      "OFR-011",
      "신고 때 첨부한 투자설명서가 없습니다. 증권신고 관리에서 증권 신고를 먼저 제출해 주세요.",
    );
  registerProspectus(
    offering.product.application.id,
    { summary, riskNotice },
    actor,
  );
}

export function publish(
  productNo: string,
  openAt: string,
  closeAt: string,
  expectedVersion: number,
  actor: string,
  nowIso: string,
) {
  const row = mustGetRow(productNo, nowIso);
  schedulePublication(
    row.offering.product.application.id,
    { openAt, closeAt },
    actor,
    nowIso,
    expectedVersion,
  );
}

export { OfferingRuleError };

/** 청약 기간. 공개 예약이 있으면 그 기간, 없으면 확정한 조건의 예정 기간이다. */
export function periodLabelOf(offering: Offering): string {
  const publication = offering.record.publication;
  if (publication)
    return `${kstDateKey(publication.openAt)} ~ ${kstDateKey(publication.closeAt)}`;
  const draft = draftOf(offering.product.application.id);
  return draft?.offerFrom && draft.offerTo
    ? `${draft.offerFrom} ~ ${draft.offerTo}`
    : "-";
}
