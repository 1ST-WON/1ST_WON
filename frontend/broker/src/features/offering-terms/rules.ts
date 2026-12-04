// 발행·공모 조건 계산과 검토 규칙. 화면(미리보기)과 서버(검증)가 같은 함수를 쓴다. 외부 상태를 읽지 않는 순수 함수만 둔다.
import { approvedAmountOf, eokWonLabel } from "@/features/applications/metrics";
import type { Application } from "@/features/applications/types";
import {
  CONTRACT_STATUS_LABELS,
  type ContractStatus,
} from "@/features/contracts/types";
import {
  REQUEST_STATUS_LABELS,
  type RequestStatus,
} from "@/features/issuance-requests/types";
import {
  amountForUnits,
  compareWon,
  formatUnits,
  formatWon,
  unitsForAmount,
} from "@/shared/lib/money";
import type { PolicySnapshot, TermCheck, TermsDraft } from "./types";

/**
 * 12/2 시연 정책(REQ-SEC-011). 법정 공통 기준이 아닌 프로젝트 시연 정책이다.
 * 70~100% 최소 성립, 5% 청약한도, 기업 70%·투자자 30% 같은 이전 기준은 쓰지 않는다.
 */
export const POLICY: PolicySnapshot & {
  allocationMethod: string;
  refundCondition: string;
  partialIssuance: string;
  subscriberType: string;
} = {
  minSuccessRatePercent: 100,
  individualLimitPercent: 30,
  marginRatePercent: 100,
  issuanceFeePercent: "2",
  brokerageFeePercent: "0.2",
  investorSharePercent: 40,
  companySharePercent: 60,
  allocationMethod: "정수 좌 균등배정",
  refundCondition: "모집 미달 시 모집 취소 및 전액 환불",
  partialIssuance: "불가",
  subscriberType: "개인 일반투자자",
};

export function policySnapshot(): PolicySnapshot {
  return {
    minSuccessRatePercent: POLICY.minSuccessRatePercent,
    individualLimitPercent: POLICY.individualLimitPercent,
    marginRatePercent: POLICY.marginRatePercent,
    issuanceFeePercent: POLICY.issuanceFeePercent,
    brokerageFeePercent: POLICY.brokerageFeePercent,
    investorSharePercent: POLICY.investorSharePercent,
    companySharePercent: POLICY.companySharePercent,
  };
}

const POSITIVE_INTEGER = /^[1-9][0-9]{0,17}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isPositiveInteger(value: string): boolean {
  return POSITIVE_INTEGER.test(value);
}

export function isRealDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

/** 입력한 1좌 금액·모집 좌수에서 바로 계산되는 값. 입력이 올바르지 않으면 null. */
export interface DerivedOffer {
  /** 목표 모집금액 = 1좌 금액 × 모집 좌수 */
  targetWon: string;
  /** 최소 성립 좌수 = 모집 좌수 × 100%(올림) */
  minUnits: string;
  /** 개인 최대 청약 좌수 = 모집 좌수 × 30%(정수 좌, 버림) */
  limitUnits: string;
  /** 개인 최대 청약금액 = 개인 최대 청약 좌수 × 1좌 금액 */
  limitWon: string;
}

export function deriveOffer(
  draft: Pick<TermsDraft, "unitPriceWon" | "units">,
  policy: Pick<
    PolicySnapshot,
    "minSuccessRatePercent" | "individualLimitPercent"
  > = POLICY,
): DerivedOffer | null {
  if (!isPositiveInteger(draft.unitPriceWon) || !isPositiveInteger(draft.units))
    return null;
  const units = BigInt(draft.units);
  const hundred = BigInt(100);
  const limitUnits = (units * BigInt(policy.individualLimitPercent)) / hundred;
  const minUnits =
    (units * BigInt(policy.minSuccessRatePercent) + hundred - BigInt(1)) /
    hundred;
  return {
    targetWon: amountForUnits(draft.units, draft.unitPriceWon),
    minUnits: minUnits.toString(),
    limitUnits: limitUnits.toString(),
    limitWon: amountForUnits(limitUnits.toString(), draft.unitPriceWon),
  };
}

/** 사업 심사 신청의 기업 희망 조건에서 만든 기본 입력값. 일정과 메모는 비워 둔다. */
export function defaultDraftFor(application: Application): TermsDraft {
  const { targetAmountWon, unitPriceWon } = application.offer;
  return {
    unitPriceWon,
    units: unitsForAmount(targetAmountWon, unitPriceWon) ?? "",
    offerFrom: "",
    offerTo: "",
    allocationDate: "",
    paymentDate: "",
    memo: "",
  };
}

function daysBetween(from: string, to: string): number {
  return (
    Math.round(
      (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
        86_400_000,
    ) + 1
  );
}

export function scheduleProblem(draft: TermsDraft): string | null {
  const { offerFrom, offerTo, allocationDate, paymentDate } = draft;
  if (!offerFrom || !offerTo || !allocationDate || !paymentDate) {
    return "청약 기간·배정 예정일·납입 마감일을 모두 입력해 주세요.";
  }
  if (![offerFrom, offerTo, allocationDate, paymentDate].every(isRealDate))
    return "존재하지 않는 날짜가 있습니다.";
  if (offerFrom > offerTo) return "청약 시작일이 종료일보다 늦습니다.";
  if (allocationDate < offerTo)
    return "배정 예정일은 청약 종료일 이후여야 합니다.";
  if (paymentDate < allocationDate)
    return "납입 마감일은 배정 예정일 이후여야 합니다.";
  return null;
}

/** 조건 검토에 쓰는, 다른 업무 단계의 현재 상태 */
export interface ContractRef {
  id: string;
  version: number;
  status: ContractStatus;
  companySharePercent: number;
  /** 체결에 쓰인 발행인 동의(동의자) */
  consentedBy?: string;
}

export interface RequestRef {
  id: string;
  status: RequestStatus;
}

export interface CheckInput {
  application: Application;
  draft: TermsDraft;
  policy: PolicySnapshot;
  contract?: ContractRef;
  request?: RequestRef;
}

export { approvedAmountOf };

/** 조건 검토 8개 항목. 입력값과 다른 단계의 현재 상태에서 계산하며 통과를 미리 정해 두지 않는다. */
export function checksOf({
  application,
  draft,
  policy,
  contract,
  request,
}: CheckInput): TermCheck[] {
  const { ipValuation } = application;
  const approvedWon = approvedAmountOf(application);
  const derived = deriveOffer(draft, policy);

  // 1. 사업 심사 및 평가 결과
  const reviewOk =
    application.status === "APPROVED" && ipValuation.status === "APPROVED";
  const valuationLabel =
    ipValuation.amountWon && ipValuation.evaluatedOn
      ? `가치평가 ${formatWon(ipValuation.amountWon)} (${ipValuation.evaluator ?? "평가기관"} · ${ipValuation.evaluatedOn})`
      : "가치평가 결과 없음";

  // 2. 발행 신청 접수 및 투자계약 체결
  const requestOk =
    request !== undefined &&
    (request.status === "RECEIVED" || request.status === "CONTRACT");
  const contractOk = contract !== undefined && contract.status === "CONCLUDED";
  let contractDetail: string;
  if (!requestOk) {
    contractDetail = request
      ? `발행 신청 ${request.id}이(가) ${REQUEST_STATUS_LABELS[request.status]} 상태입니다.`
      : "접수된 발행 신청이 없습니다.";
  } else if (!contract) {
    contractDetail = `발행 신청 ${request.id} 접수됨 · 등록된 투자계약이 없습니다.`;
  } else if (contract.status !== "CONCLUDED") {
    contractDetail = `계약 ${contract.id} v${contract.version}이(가) ${CONTRACT_STATUS_LABELS[contract.status]} 상태입니다. 체결이 필요합니다.`;
  } else {
    contractDetail = `발행 신청 ${request.id} 접수 · 계약 ${contract.id} v${contract.version} 체결 완료${contract.consentedBy ? ` · 발행인 동의(${contract.consentedBy})` : ""}`;
  }

  // 3. 모집금액 및 좌수
  let amountOk = false;
  let amountDetail: string;
  if (!derived) {
    amountDetail = "1좌 금액과 모집 좌수를 양의 정수로 입력해 주세요.";
  } else if (compareWon(derived.targetWon, approvedWon) > 0) {
    amountDetail = `공모 목표 ${formatWon(derived.targetWon)}이(가) 심사 승인 조달금액 ${formatWon(approvedWon)}을(를) 넘습니다.`;
  } else {
    amountOk = true;
    amountDetail = `${formatWon(derived.targetWon)} = ${formatWon(draft.unitPriceWon)} × ${formatUnits(draft.units)} (심사 승인 ${eokWonLabel(approvedWon)} 이내)`;
  }

  // 4. 최소 성립 비율
  const rateOk = policy.minSuccessRatePercent === POLICY.minSuccessRatePercent;

  // 5. 개인 누적 청약한도
  const limitPolicyOk =
    policy.individualLimitPercent === POLICY.individualLimitPercent;
  const limitOk =
    limitPolicyOk &&
    derived !== null &&
    BigInt(derived.limitUnits) >= BigInt(1);
  let limitDetail: string;
  if (!limitPolicyOk)
    limitDetail = `${policy.individualLimitPercent}%가 적용되어 있습니다. 시연 정책은 ${POLICY.individualLimitPercent}%입니다.`;
  else if (!derived) limitDetail = "모집 좌수를 입력하면 계산됩니다.";
  else if (!limitOk)
    limitDetail =
      "개인 최대 청약 좌수가 1좌 미만입니다. 모집 좌수를 늘려 주세요.";
  else
    limitDetail = `${policy.individualLimitPercent}% 적용 · ${formatUnits(derived.limitUnits)} (${formatWon(derived.limitWon)})`;

  // 6. 일정
  const problem = scheduleProblem(draft);

  // 7. 이익배분 구조는 체결된 계약을 따른다.
  const shareOk =
    contract !== undefined &&
    contract.companySharePercent === POLICY.companySharePercent &&
    policy.companySharePercent + policy.investorSharePercent === 100 &&
    policy.investorSharePercent === POLICY.investorSharePercent;
  let shareDetail: string;
  if (!contract)
    shareDetail = "체결 계약이 없어 계약상 배분율을 확인할 수 없습니다.";
  else if (contract.companySharePercent !== POLICY.companySharePercent) {
    shareDetail = `계약상 기업 ${contract.companySharePercent}% / 투자자 ${100 - contract.companySharePercent}%입니다. 시연 정책은 기업 ${POLICY.companySharePercent}% / 투자자 ${POLICY.investorSharePercent}%입니다.`;
  } else if (!shareOk)
    shareDetail = "정책의 이익배분율 합계가 100%가 아닙니다.";
  else
    shareDetail = `기업 ${policy.companySharePercent}% / 투자자 ${policy.investorSharePercent}% (합계 100%) · 계약 ${contract.id} v${contract.version}`;

  // 8. 증거금률 및 수수료
  const feeOk =
    policy.marginRatePercent === POLICY.marginRatePercent &&
    policy.issuanceFeePercent === POLICY.issuanceFeePercent &&
    policy.brokerageFeePercent === POLICY.brokerageFeePercent;

  return [
    {
      id: "review",
      label: "사업 심사 및 평가 결과 확인",
      ok: reviewOk,
      detail: reviewOk
        ? `사업 심사 승인 · ${valuationLabel}`
        : "승인된 사업과 승인된 평가 결과가 필요합니다.",
    },
    {
      id: "contract",
      label: "투자계약 체결 확인",
      ok: requestOk && contractOk,
      detail: contractDetail,
    },
    {
      id: "amount",
      label: "모집금액 및 좌수 검증",
      ok: amountOk,
      detail: amountDetail,
    },
    {
      id: "rate",
      label: "최소 성립 비율",
      ok: rateOk,
      detail: rateOk
        ? `${policy.minSuccessRatePercent}% 고정`
        : `${policy.minSuccessRatePercent}%가 적용되어 있습니다. 시연 정책은 ${POLICY.minSuccessRatePercent}%로 고정입니다.`,
    },
    {
      id: "limit",
      label: "개인 누적 청약한도",
      ok: limitOk,
      detail: limitDetail,
    },
    {
      id: "schedule",
      label: "청약·배정·납입 일정",
      ok: problem === null,
      detail:
        problem ??
        `청약 ${daysBetween(draft.offerFrom, draft.offerTo)}일 · 배정 ${draft.allocationDate} · 납입 ${draft.paymentDate}`,
    },
    { id: "share", label: "이익배분 구조", ok: shareOk, detail: shareDetail },
    {
      id: "fee",
      label: "증거금률 및 수수료",
      ok: feeOk,
      detail: feeOk
        ? `증거금률 ${policy.marginRatePercent}% · 발행 주선 ${policy.issuanceFeePercent}% · 매매 중개 편도 ${policy.brokerageFeePercent}%`
        : "증거금률 또는 수수료율이 시연 정책과 다릅니다.",
    },
  ];
}
