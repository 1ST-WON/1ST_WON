import type { ChecklistItem } from "./types";

// SEC-008 요건 체크리스트 항목.
// 항목 구성은 가정이다(우리투자증권 내부 기준 미확인). 기준이 확정되면 이 목록만 바꾼다.
export const IP_APPROVAL_ITEM_ID = "ip-valuation-approved";

export const CHECKLIST_DEFINITIONS: ReadonlyArray<
  Pick<ChecklistItem, "id" | "category" | "label" | "guide">
> = [
  {
    id: "asset-ownership",
    category: "기초자산 요건",
    label: "기초자산 권리 귀속",
    guide:
      "특허·사업 권리가 신청 기업에 귀속되어 있고 존속기간이 사업 기간 이상 남아 있는지 확인합니다.",
  },
  {
    id: "asset-encumbrance",
    category: "기초자산 요건",
    label: "권리 제한·분쟁 여부",
    guide:
      "질권·전용실시권 설정, 소송·심판 등 권리 행사를 제한하는 사유가 없는지 확인합니다.",
  },
  {
    id: "cashflow-source",
    category: "현금흐름",
    label: "수익 발생 구조",
    guide:
      "매출원과 수익 인식 시점이 구체적이고, 투자자 배분 재원이 사업 수익에서 나오는지 확인합니다.",
  },
  {
    id: "cashflow-projection",
    category: "현금흐름",
    label: "현금흐름 추정 타당성",
    guide:
      "사업계획서의 매출·비용 추정 근거가 재무제표와 시장 자료에 비춰 합리적인지 검토합니다.",
  },
  {
    id: "joint-structure",
    category: "공동사업 구조",
    label: "공동사업 · 손익 귀속",
    guide:
      "기업이 사업을 수행하고 투자자에게 손익이 귀속되는 투자계약증권 요건을 충족하는지 확인합니다.",
  },
  {
    id: "joint-distribution",
    category: "공동사업 구조",
    label: "수익배분 방식",
    guide:
      "기업 몫과 투자자 몫의 수익배분 비율과 정산 방식이 명확하게 정해져 있는지 확인합니다.",
  },
  {
    id: IP_APPROVAL_ITEM_ID,
    category: "IP 가치평가",
    label: "IP 가치평가 승인 여부",
    guide:
      "외부 평가기관의 가치평가 결과가 심사 책임자 승인을 받았는지 확인합니다. 승인 전에는 '충족'으로 입력할 수 없습니다.",
  },
  {
    id: "ip-valuation-fit",
    category: "IP 가치평가",
    label: "평가금액 대비 조달 규모",
    guide:
      "희망 조달금액이 평가금액에 비춰 과도하지 않은지 검토합니다. 평가금액은 참고 자료이며 모집총액을 정하지 않습니다.",
  },
];

export const CHECKLIST_OPINION_MAX = 500;

export function isChecklistItemComplete(
  item: Pick<ChecklistItem, "result" | "opinion">,
): boolean {
  return item.result !== null && item.opinion.trim() !== "";
}

export function checklistProgress(items: ChecklistItem[]) {
  return {
    done: items.filter(isChecklistItemComplete).length,
    total: items.length,
    notMet: items.filter((item) => item.result === "NOT_MET").length,
  };
}
