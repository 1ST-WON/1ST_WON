import type { components } from "@/shared/api/schema";
import type { Tone } from "@/features/projects/labels";

type Schemas = components["schemas"];
export type Stage = { label: string; tone: Tone };

// 조회가 끝나지 않았거나 실패하면 단계를 단정하지 않는다.
const UNKNOWN: Stage = { label: "진행 단계 확인 중", tone: "gray" };
const ZERO_AMOUNT = "0";

type PrepProject = {
  status: Schemas["ProjectStatus"];
  offeringId: string | null;
};

export function prepStage(
  project: PrepProject,
  detail: { issuanceApplicationId: string | null } | undefined,
  contract: { status: Schemas["ContractStatus"] } | null | undefined,
): Stage {
  switch (project.status) {
    case "DRAFT":
      return { label: "서류 첨부 · 심사 신청이 필요합니다", tone: "warn" };
    case "SUBMITTED":
    case "UNDER_REVIEW":
      return { label: "증권사 심사 진행 중", tone: "blue" };
    case "SUPPLEMENT_REQUIRED":
      return { label: "심사 보완 요청 · 사유 확인이 필요합니다", tone: "warn" };
    case "REJECTED":
      return { label: "심사 반려 · 사유 확인이 필요합니다", tone: "red" };
    case "APPROVED":
      break;
    default:
      return UNKNOWN;
  }
  if (project.offeringId) return { label: "공모 진행 중", tone: "blue" };
  if (!detail) return UNKNOWN;
  if (!detail.issuanceApplicationId)
    return { label: "심사 승인 · 발행 신청이 필요합니다", tone: "warn" };
  if (contract === undefined) return UNKNOWN;
  if (contract === null)
    return { label: "발행 신청 완료 · 증권사 검토 대기", tone: "blue" };
  switch (contract.status) {
    case "PROPOSED":
      return {
        label: "투자계약안 도착 · 계약 동의가 필요합니다",
        tone: "warn",
      };
    case "ACCEPTED":
      return { label: "계약 체결 완료 · 증권 생성 대기", tone: "blue" };
    case "REJECTED":
      return { label: "계약안 거절 · 새 계약안 대기", tone: "warn" };
    default:
      return UNKNOWN;
  }
}

type Round = {
  status: Schemas["DistributionRoundStatus"];
  payoutRequestId: string | null;
  totalPayableAmount: string;
};
type Report = { reviewStatus: string };

export function liveStage(
  lifecycle: Schemas["SecurityLifecycleStatus"] | undefined,
  rounds: Round[] | undefined,
  reports: Report[] | undefined,
): Stage {
  if (!lifecycle) return UNKNOWN;
  if (lifecycle === "CLOSING" || lifecycle === "REDEEMING")
    return { label: "사업 종료 절차 진행 중", tone: "blue" };
  if (!rounds || !reports) return UNKNOWN;
  const [round] = rounds;
  if (round) return roundStage(round);
  const [report] = reports;
  if (!report) return { label: "실적 제출이 필요합니다", tone: "warn" };
  if (report.reviewStatus === "REJECTED")
    return { label: "실적 반려 · 재제출이 필요합니다", tone: "red" };
  if (report.reviewStatus === "APPROVED")
    return { label: "실적 승인 · 분배 확정 대기", tone: "blue" };
  return { label: "증권사 실적 검토 중", tone: "blue" };
}

function roundStage(round: Round): Stage {
  switch (round.status) {
    case "COMPLETED":
      return round.totalPayableAmount === ZERO_AMOUNT
        ? { label: "분배금 0원 · 지급 없이 완료", tone: "ok" }
        : { label: "분배금 지급 완료", tone: "ok" };
    case "PAYING":
      return { label: "분배금 지급 처리 중", tone: "blue" };
    case "ON_HOLD":
      return { label: "분배금 지급 보류 · 증권사 확인 중", tone: "warn" };
    case "CONFIRMED":
      return round.payoutRequestId
        ? { label: "지급 요청 접수 · 증권사 처리 대기", tone: "blue" }
        : { label: "분배 확정 · 지급 요청이 필요합니다", tone: "warn" };
    default:
      return { label: "분배금 산정 중", tone: "blue" };
  }
}
