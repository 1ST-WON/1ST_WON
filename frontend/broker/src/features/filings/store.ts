import type { HistoryEntry } from "@/features/applications/types";
import { confirmedProductNos } from "@/features/offering-terms/store";
import {
  OfferingRuleError,
  DEFAULT_RISK_NOTICE,
  applyMockFilingResponse,
  listOfferings,
  publicationPhase,
  registerProspectus,
  saveFilingDraft,
  submitFiling,
  type Offering,
} from "@/features/offerings/store";
import { kstDateKey } from "@/shared/lib/datetime";
import type { UploadedFileInfo } from "@/shared/lib/upload";
import { STAGES, type FilingQuery, type FilingStage } from "./types";

export { OfferingRuleError };

export interface FilingRow {
  productNo: string;
  offering: Offering;
  stage: FilingStage;
  /** 신고 제출 상태 글자 */
  progress: string;
  /** 효력 상태 글자 */
  effect: string;
}

function rowOf(
  productNo: string,
  offering: Offering,
  nowIso: string,
): FilingRow {
  const { filing } = offering.record;
  const phase = publicationPhase(offering.record, nowIso);

  // 제출하면 신고 승인과 효력 발생까지 한 번에 기록하므로 제출 전과 제출 완료 두 가지뿐이다.
  const submitted = filing.status !== "DRAFT";
  const stage: FilingStage = !submitted
    ? "WRITING"
    : phase === "CLOSED"
      ? "EXPIRED"
      : "EFFECTIVE";
  const progress = submitted ? "제출 완료" : "제출 전";
  const effect = !submitted
    ? "-"
    : stage === "EXPIRED"
      ? "효력 종료"
      : "효력 발생";
  return { productNo, offering, stage, progress, effect };
}

/** 발행·공모 조건을 확정한 상품이 증권신고 대상이다. */
function allRows(nowIso: string): FilingRow[] {
  const productNos = confirmedProductNos();
  return listOfferings()
    .flatMap((offering): FilingRow[] => {
      const productNo = productNos.get(offering.product.application.id);
      return productNo ? [rowOf(productNo, offering, nowIso)] : [];
    })
    .sort((a, b) => b.productNo.localeCompare(a.productNo));
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type FilingFilter = Omit<FilingQuery, "stage" | "page" | "size">;

function matches(row: FilingRow, filter: FilingFilter) {
  const { application } = row.offering.product;
  if (!includes(row.productNo, filter.productNo)) return false;
  if (!includes(application.project.title, filter.title)) return false;
  if (!includes(application.company.name, filter.company)) return false;
  if (filter.from || filter.to) {
    const submittedAt = row.offering.record.filing.submittedAt;
    if (!submittedAt) return false;
    const date = kstDateKey(submittedAt);
    if (filter.from && date < filter.from) return false;
    if (filter.to && date > filter.to) return false;
  }
  return true;
}

export function searchFilings(
  query: FilingQuery,
  nowIso: string,
): { items: FilingRow[]; totalCount: number } {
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
  filter: FilingFilter,
  nowIso: string,
): Record<FilingStage | "ALL", number> {
  const counts = Object.fromEntries(
    [...STAGES, "ALL"].map((key) => [key, 0]),
  ) as Record<FilingStage | "ALL", number>;
  for (const row of allRows(nowIso)) {
    if (!matches(row, filter)) continue;
    counts[row.stage] += 1;
    counts.ALL += 1;
  }
  return counts;
}

export function getFilingRow(
  productNo: string,
  nowIso: string,
): FilingRow | null {
  return allRows(nowIso).find((row) => row.productNo === productNo) ?? null;
}

/** 제출 전인 신고서만 제출할 수 있다. */
export function canSubmit(row: FilingRow): boolean {
  return row.stage === "WRITING";
}

/** 제출하면 승인·효력 발생까지 한 번에 처리되므로 처리 이력은 한 줄이다. */
export function eventsOf(offering: Offering): HistoryEntry[] {
  const { filing } = offering.record;
  const submitted = filing.events.find((event) => event.status === "SUBMITTED");
  if (!submitted) return [];
  return [
    {
      at: submitted.at,
      actor: submitted.actor,
      action: "증권신고 제출 · 효력 발생",
      note: filing.receiptNo,
    },
  ];
}

function mustGetRow(productNo: string, nowIso: string): FilingRow {
  const row = getFilingRow(productNo, nowIso);
  if (!row)
    throw new OfferingRuleError("OFR-404", "증권신고 대상 상품이 아닙니다.");
  return row;
}

export interface FilingDocuments {
  /** 증권신고서(필수) */
  filing?: UploadedFileInfo;
  /** 투자설명서(필수). 공모상품 상세와 MTS 공개에 쓴다. */
  disclosure?: UploadedFileInfo;
  /** IP 가치평가서(선택). 증권사 직원만 본다. */
  ipValuation?: UploadedFileInfo;
}

/**
 * 증권 신고 제출. 문서 3종과 함께 제출 상태, 승인, 효력 발생을 같은 시각으로 한 번에 기록한다.
 * 파일 저장소 연동 전이라 파일 본문은 저장하지 않고 파일 정보만 남긴다.
 */
export function submit(
  productNo: string,
  documents: FilingDocuments,
  actor: string,
  nowIso: string,
) {
  const { offering } = mustGetRow(productNo, nowIso);
  const { application } = offering.product;
  if (!documents.filing)
    throw new OfferingRuleError(
      "OFR-002",
      "증권신고서 파일(PDF)을 첨부해 주세요.",
    );
  if (!documents.disclosure)
    throw new OfferingRuleError(
      "OFR-011",
      "투자설명서 파일(PDF)을 첨부해 주세요.",
    );
  const { prospectus } = offering.record;
  registerProspectus(
    application.id,
    {
      summary: prospectus?.summary ?? application.project.summary,
      riskNotice: prospectus?.riskNotice ?? DEFAULT_RISK_NOTICE,
      document: documents.disclosure,
    },
    actor,
  );
  saveFilingDraft(
    application.id,
    {
      memo: "",
      document: documents.filing,
      ipValuationDocument: documents.ipValuation,
    },
    actor,
  );
  submitFiling(application.id, actor, nowIso);
  applyMockFilingResponse(application.id, "ACCEPT", undefined, nowIso);
  applyMockFilingResponse(application.id, "MAKE_EFFECTIVE", undefined, nowIso);
}
