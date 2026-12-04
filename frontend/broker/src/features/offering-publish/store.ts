import { typeOf } from "@/features/contracts/store";
import { confirmedProductNos, draftOf } from "@/features/offering-terms/store";
import {
  OfferingRuleError,
  isProspectusCurrent,
  listOfferings,
  publicationPhase,
  recordDueDiligence,
  registerProspectus,
  schedulePublication,
  cancelPublication,
  type Offering,
} from "@/features/offerings/store";
import {
  FILING_STATUS_LABELS,
  type PublicationPhase,
} from "@/features/offerings/types";
import { kstDateKey } from "@/shared/lib/datetime";
import {
  FINDINGS_MAX,
  RISK_NOTICE_MAX,
  RISK_NOTICE_MIN,
  STAGES,
  SUMMARY_MAX,
  type PublishQuery,
  type Requirement,
} from "./types";

export interface PublishRow {
  productNo: string;
  offering: Offering;
  phase: PublicationPhase;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

/** 발행·공모 조건을 확정한 상품이 공개 관리 대상이다. */
function allRows(nowIso: string): PublishRow[] {
  const productNos = confirmedProductNos();
  return listOfferings()
    .flatMap((offering): PublishRow[] => {
      const productNo = productNos.get(offering.product.application.id);
      return productNo
        ? [
            {
              productNo,
              offering,
              phase: publicationPhase(offering.record, nowIso),
            },
          ]
        : [];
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
  if (filter.publish && row.phase !== filter.publish) return false;
  if (filter.subscription && row.phase !== filter.subscription) return false;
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
    .filter((row) => !query.stage || row.phase === query.stage);
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countByStage(
  filter: PublishFilter,
  nowIso: string,
): Record<PublicationPhase | "ALL", number> {
  const counts = Object.fromEntries(
    [...STAGES, "ALL"].map((key) => [key, 0]),
  ) as Record<PublicationPhase | "ALL", number>;
  for (const row of allRows(nowIso)) {
    if (!matches(row, filter)) continue;
    counts[row.phase] += 1;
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

/** 공개 요건 5가지. 모두 충족해야 상품을 공개할 수 있다. */
export function requirementsOf(offering: Offering): Requirement[] {
  const { record } = offering;
  const { filing, prospectus, dueDiligence } = record;
  const current = isProspectusCurrent(offering);
  const hasRisk = Boolean(prospectus?.riskNotice.trim()) && current;
  return [
    {
      id: "terms",
      label: "발행·공모 조건 확정",
      done: true,
      detail: "조건 확정 완료",
    },
    {
      id: "filing",
      label: "증권신고 효력 확인",
      done: filing.status === "EFFECTIVE",
      detail: FILING_STATUS_LABELS[filing.status],
    },
    {
      id: "prospectus",
      label: "투자설명서 등록",
      done: current,
      detail: !prospectus
        ? "미등록"
        : current
          ? "등록 완료"
          : "발행 조건 변경 · 재등록 필요",
    },
    {
      id: "risk",
      label: "투자위험·권리 정보 등록",
      done: hasRisk,
      detail: hasRisk ? "등록 완료" : "미등록",
    },
    {
      id: "review",
      label: "투자자 공개 정보 검토",
      done: dueDiligence?.result === "NO_ISSUE",
      detail: dueDiligence?.result === "NO_ISSUE" ? "검토 완료" : "검토 대기",
    },
  ];
}

function mustGetRow(productNo: string, nowIso: string): PublishRow {
  const row = getPublishRow(productNo, nowIso);
  if (!row)
    throw new OfferingRuleError("OFR-404", "공개 관리 대상 상품이 아닙니다.");
  return row;
}

/** 공개 정보(투자설명서 요약·투자위험 고지)를 등록·수정한다. 첨부 파일 저장소 연동 전이라 파일은 시연용 정보만 남긴다. */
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
  const { application } = offering.product;
  const document = offering.record.prospectus?.document ?? {
    name: `투자설명서_${application.company.name}.pdf`,
    sizeBytes: "2210334",
    uploadedAt: nowIso,
  };
  registerProspectus(application.id, { summary, riskNotice, document }, actor);
}

/** 공개될 정보를 담당자가 검토했다는 기록. 실사 기록(이상 없음)으로 남긴다. */
export function completeReview(
  productNo: string,
  findings: string,
  actor: string,
  nowIso: string,
) {
  const row = mustGetRow(productNo, nowIso);
  const text = findings.trim();
  if (
    !isProspectusCurrent(row.offering) ||
    !row.offering.record.prospectus?.riskNotice.trim()
  ) {
    throw new OfferingRuleError(
      "OFR-014",
      "투자설명서와 투자위험·권리 정보를 먼저 등록해 주세요.",
    );
  }
  if (text === "")
    throw new OfferingRuleError("OFR-015", "검토 의견을 입력해 주세요.");
  if (text.length > FINDINGS_MAX) {
    throw new OfferingRuleError(
      "OFR-015",
      `검토 의견은 ${FINDINGS_MAX}자 이내로 입력해 주세요.`,
    );
  }
  recordDueDiligence(
    row.offering.product.application.id,
    {
      conductedOn: kstDateKey(nowIso),
      method: "DOCUMENT",
      findings: text,
      result: "NO_ISSUE",
    },
    actor,
  );
}

export function publish(
  productNo: string,
  openAt: string,
  closeAt: string,
  actor: string,
  nowIso: string,
) {
  const row = mustGetRow(productNo, nowIso);
  schedulePublication(
    row.offering.product.application.id,
    { openAt, closeAt },
    actor,
    nowIso,
  );
}

export function cancel(productNo: string, actor: string, nowIso: string) {
  const row = mustGetRow(productNo, nowIso);
  cancelPublication(row.offering.product.application.id, actor, nowIso);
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
