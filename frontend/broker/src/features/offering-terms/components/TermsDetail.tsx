import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { eokWonLabel, projectPeriodOf } from "@/features/applications/metrics";

import { CONTRACT_STATUS_LABELS } from "@/features/contracts/types";
import { formatWon } from "@/shared/lib/money";
import { approvedAmountOf, POLICY } from "../rules";
import { type ConditionRow } from "../store";
import { SECURITY_TYPE } from "../types";
import { TermsDetailClient, type TermsView } from "./TermsDetailClient";

async function buildView(row: ConditionRow): Promise<TermsView> {
  const { condition, application } = row;
  const { ipValuation } = application;
  const contract = await read<
    typeof import("@/features/contracts/store").contractOf
  >("features/contracts/store/contractOf", application.id);
  const locked = condition.status === "CONFIRMED";

  // 확정된 조건은 확정 당시의 입력값을 보여 준다.
  const draft = condition.confirmation?.draft ?? condition.draft;

  const contractLabel = contract
    ? `${contract.id} v${contract.version} · ${CONTRACT_STATUS_LABELS[contract.status]}`
    : "체결 계약 없음";
  const investorShare = contract
    ? 100 - contract.companySharePercent
    : POLICY.investorSharePercent;
  const companyShare = contract
    ? contract.companySharePercent
    : POLICY.companySharePercent;

  return {
    productNo: condition.productNo,
    title: application.project.title,
    status: condition.status,
    termsVersion: condition.termsVersion,
    basic: [
      ["사업명", application.project.title],
      ["기업명", application.company.name],
      [
        "사업 심사 결과",
        application.status === "APPROVED" ? "승인 완료" : "미승인",
      ],
      [
        "가치평가 결과",
        ipValuation.status === "APPROVED" ? "승인 완료" : "미승인",
      ],
      [
        "가치평가 금액",
        ipValuation.amountWon ? formatWon(ipValuation.amountWon) : "-",
      ],
      ["증권 유형", SECURITY_TYPE],
      ["심사 승인 조달금액", eokWonLabel(approvedAmountOf(application))],
      ["기업 희망 모집금액", eokWonLabel(application.offer.targetAmountWon)],
      ["담당자", condition.assignee],
    ],
    draft,
    locked,
    checks: await read<typeof import("../store").checksForRow>(
      "features/offering-terms/store/checksForRow",
      row,
    ),
    rightRows: [
      ["체결 계약", contractLabel],
      [
        "계약상 투자자 권리",
        contract?.rights ?? "체결된 계약 기준으로 표시됩니다.",
      ],
      ["사업기간", projectPeriodOf(application)],
      ["투자자 이익배분율", `${investorShare}%`],
      ["기업 이익배분율", `${companyShare}%`],
      [
        "계약상 권리 소멸 조건",
        "사업 종료와 최종 정산 후 계약에 정한 바에 따라 권리가 소멸합니다.",
      ],
      ["원금 상환", "별도 원금 상환 의무 없음"],
    ],
    history: condition.history,
  };
}

export const TermsDetail = asyncView(async function TermsDetail({
  row,
}: {
  row: ConditionRow;
}) {
  const view = await buildView(row);
  // 저장·상태 변경으로 이력이 늘면 입력 상태를 서버 값으로 다시 맞춘다.
  return (
    <TermsDetailClient
      key={`${view.productNo}-${view.history.length}`}
      view={view}
    />
  );
});
