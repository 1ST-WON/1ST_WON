import type { HistoryEntry } from "@/features/applications/types";
import { typeOf } from "@/features/contracts/store";
import { confirmedProductNos } from "@/features/offering-terms/store";
import {
  OfferingRuleError,
  applyMockFilingResponse,
  listOfferings,
  publicationPhase,
  saveFilingDraft,
  submitFiling,
  MOCK_REGULATOR,
  type Offering,
} from "@/features/offerings/store";
import { FILING_STATUS_LABELS } from "@/features/offerings/types";
import { kstDateKey } from "@/shared/lib/datetime";
import {
  STAGES,
  type FilingQuery,
  type FilingStage,
  type NextStep,
} from "./types";

export { OfferingRuleError };

/** 심사 착수는 증권신고서 상태에 없는 단계라 이 화면에서 따로 기록한다. */
interface Extras {
  started: Set<string>;
  events: Map<string, HistoryEntry[]>;
}

const globalStore = globalThis as typeof globalThis & {
  __filingExtras?: Extras;
};

function extras(): Extras {
  if (!globalStore.__filingExtras) {
    // 예시 데이터: APP-2611-0016은 제출 후 심사가 이미 시작된 상태다.
    globalStore.__filingExtras = {
      started: new Set(["APP-2611-0016"]),
      events: new Map(),
    };
  }
  return globalStore.__filingExtras;
}

export interface FilingRow {
  productNo: string;
  offering: Offering;
  stage: FilingStage;
  /** 심사 진행상태 글자 */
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
  const started = extras().started.has(offering.product.application.id);
  const phase = publicationPhase(offering.record, nowIso);

  let stage: FilingStage;
  let progress: string;
  if (filing.status === "DRAFT" || filing.status === "CORRECTION_REQUESTED") {
    stage = "WRITING";
    progress = filing.status === "DRAFT" ? "작성 중" : "보완 필요";
  } else if (filing.status === "SUBMITTED") {
    stage = started ? "REVIEWING" : "SUBMITTED";
    progress = started ? "심사 중" : "제출 완료";
  } else if (filing.status === "ACCEPTED") {
    stage = "REVIEWING";
    progress = "심사 완료";
  } else {
    stage = phase === "CLOSED" ? "EXPIRED" : "EFFECTIVE";
    progress = "심사 완료";
  }
  const effect =
    stage === "WRITING"
      ? "-"
      : stage === "EFFECTIVE"
        ? "효력 발생"
        : stage === "EXPIRED"
          ? "효력 종료"
          : "효력 대기";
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
  if (filter.type && typeOf(application) !== filter.type) return false;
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

/** 지금 눌러야 할 다음 단계. 효력 발생 이후에는 없다. */
export function nextStepOf(row: FilingRow): NextStep | null {
  const { filing } = row.offering.record;
  if (row.stage === "WRITING") return "submit";
  if (filing.status === "SUBMITTED")
    return row.stage === "SUBMITTED" ? "start" : "accept";
  if (filing.status === "ACCEPTED") return "effect";
  return null;
}

/** 이 화면에서 따로 남긴 처리(심사 착수 등)와 증권신고서 처리 이력을 시간순으로 합친다. */
export function eventsOf(offering: Offering): HistoryEntry[] {
  const id = offering.product.application.id;
  const filingEvents: HistoryEntry[] = offering.record.filing.events.map(
    (event) => ({
      at: event.at,
      actor: event.actor,
      action: FILING_STATUS_LABELS[event.status],
      note: event.note,
    }),
  );
  return [...filingEvents, ...(extras().events.get(id) ?? [])].sort((a, b) =>
    a.at.localeCompare(b.at),
  );
}

function mustGetRow(productNo: string, nowIso: string): FilingRow {
  const row = getFilingRow(productNo, nowIso);
  if (!row)
    throw new OfferingRuleError("OFR-404", "증권신고 대상 상품이 아닙니다.");
  return row;
}

function addExtra(appId: string, entry: HistoryEntry) {
  const map = extras().events;
  map.set(appId, [...(map.get(appId) ?? []), entry]);
}

/** 신고서 제출. 파일 저장소 연동 전이라 신고서 파일은 시연용 정보로 기록한다. */
export function submit(
  productNo: string,
  memo: string,
  actor: string,
  nowIso: string,
) {
  const { offering } = mustGetRow(productNo, nowIso);
  const { application } = offering.product;
  const { filing } = offering.record;
  saveFilingDraft(
    application.id,
    {
      memo: memo.trim(),
      document: filing.document ?? {
        name: `증권신고서_${application.company.name}.pdf`,
        sizeBytes: "3482113",
        uploadedAt: nowIso,
      },
    },
    actor,
  );
  submitFiling(application.id, actor);
  extras().started.delete(application.id);
}

export function startReview(productNo: string, actor: string, nowIso: string) {
  const { offering } = mustGetRow(productNo, nowIso);
  const id = offering.product.application.id;
  if (
    offering.record.filing.status !== "SUBMITTED" ||
    extras().started.has(id)
  ) {
    throw new OfferingRuleError(
      "OFR-409",
      "심사를 시작할 수 있는 상태가 아닙니다. 화면을 새로고침해 주세요.",
    );
  }
  extras().started.add(id);
  addExtra(id, {
    at: nowIso,
    actor: MOCK_REGULATOR,
    action: "심사 착수",
    note: `접수 확인 · 처리자 ${actor}`,
  });
}

export function acceptFiling(productNo: string, nowIso: string) {
  const { offering } = mustGetRow(productNo, nowIso);
  const id = offering.product.application.id;
  if (!extras().started.has(id))
    throw new OfferingRuleError(
      "OFR-409",
      "심사가 시작된 신고서만 심사 완료 처리할 수 있습니다.",
    );
  applyMockFilingResponse(id, "ACCEPT");
}

export function requestCorrection(
  productNo: string,
  reason: string,
  nowIso: string,
) {
  const { offering } = mustGetRow(productNo, nowIso);
  const id = offering.product.application.id;
  applyMockFilingResponse(id, "REQUEST_CORRECTION", reason);
  extras().started.delete(id);
}

export function registerEffect(productNo: string, nowIso: string) {
  const { offering } = mustGetRow(productNo, nowIso);
  applyMockFilingResponse(offering.product.application.id, "MAKE_EFFECTIVE");
}
