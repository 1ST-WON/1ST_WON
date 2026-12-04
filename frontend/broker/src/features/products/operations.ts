import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import { isValidWonAmount, toWonDigits } from "@/shared/lib/money";
import { percentInputToBp } from "@/shared/lib/percent";
import { currentUser } from "@/features/portal/data";
import {
  ProductRuleError,
  checkSubscription,
  saveJointVentureStructure,
  saveOfferingTerms,
  saveSubscriptionLimit,
} from "./store";
import {
  DISTRIBUTION_BASES,
  SETTLEMENT_CYCLES,
  type ActionResult,
  type DistributionBasis,
  type InvestorType,
  type SettlementCycle,
  type SubscriptionCheckResult,
} from "./types";

const COUNT_PATTERN = /^(0|[1-9][0-9]{0,17})$/;
const OPERATOR_MAX_LENGTH = 50;
const DESCRIPTION_MAX_LENGTH = 500;
const BASIS_MAX_LENGTH = 200;

async function run(id: string, mutate: () => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate();
  } catch (error) {
    if (error instanceof ProductRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function saveOfferingTermsAction(
  id: string,
  input: {
    totalAmountWon: string;
    unitPriceWon: string;
    units: string;
    minSuccessRatePercent: string;
    minUnits: string;
  },
): Promise<ActionResult> {
  const totalAmountWon = toWonDigits(String(input.totalAmountWon ?? ""));
  const unitPriceWon = toWonDigits(String(input.unitPriceWon ?? ""));
  if (!isValidWonAmount(totalAmountWon) || !isValidWonAmount(unitPriceWon)) {
    return {
      ok: false,
      message: "모집총액과 1좌 금액을 원 단위로 입력해 주세요.",
    };
  }
  const { units, minUnits, minSuccessRatePercent } = input;
  if (
    ![units, minUnits, minSuccessRatePercent].every(
      (value) => typeof value === "string" && COUNT_PATTERN.test(value),
    )
  ) {
    return { ok: false, message: "좌수와 비율은 정수로 입력해 주세요." };
  }
  return run(id, () =>
    saveOfferingTerms(
      id,
      { totalAmountWon, unitPriceWon, units, minSuccessRatePercent, minUnits },
      currentUser.name,
    ),
  );
}

function isOneOf<T extends string>(
  options: readonly T[],
  value: unknown,
): value is T {
  return (
    typeof value === "string" && (options as readonly string[]).includes(value)
  );
}

export async function saveJointVentureStructureAction(
  id: string,
  input: {
    operator: string;
    distributionBasis: DistributionBasis;
    settlementCycle: SettlementCycle;
    companySharePercent: string;
    investorSharePercent: string;
    description: string;
    confirmsJointBusiness: boolean;
    confirmsProfitAttribution: boolean;
  },
): Promise<ActionResult> {
  const operator = String(input.operator ?? "").trim();
  const description = String(input.description ?? "").trim();
  if (operator === "" || operator.length > OPERATOR_MAX_LENGTH) {
    return {
      ok: false,
      message: `사업 수행 주체를 ${OPERATOR_MAX_LENGTH}자 이내로 입력해 주세요.`,
    };
  }
  if (description.length > DESCRIPTION_MAX_LENGTH) {
    return {
      ok: false,
      message: `배분 방식 설명은 ${DESCRIPTION_MAX_LENGTH}자 이내로 입력해 주세요.`,
    };
  }
  if (
    !isOneOf(DISTRIBUTION_BASES, input.distributionBasis) ||
    !isOneOf(SETTLEMENT_CYCLES, input.settlementCycle)
  ) {
    return { ok: false, message: "배분 기준과 정산 주기를 선택해 주세요." };
  }
  const companyShareBp = percentInputToBp(
    String(input.companySharePercent ?? ""),
  );
  const investorShareBp = percentInputToBp(
    String(input.investorSharePercent ?? ""),
  );
  if (companyShareBp === null || investorShareBp === null) {
    return {
      ok: false,
      message:
        "수익배분 비율은 0~100% 사이, 소수점 둘째 자리까지 입력해 주세요.",
    };
  }
  return run(id, () =>
    saveJointVentureStructure(
      id,
      {
        operator,
        description,
        distributionBasis: input.distributionBasis,
        settlementCycle: input.settlementCycle,
        companyShareBp,
        investorShareBp,
        confirmsJointBusiness: input.confirmsJointBusiness === true,
        confirmsProfitAttribution: input.confirmsProfitAttribution === true,
      },
      currentUser.name,
    ),
  );
}

export async function saveSubscriptionLimitAction(
  id: string,
  input: { perInvestorLimitWon: string; basis: string },
): Promise<ActionResult> {
  const perInvestorLimitWon = toWonDigits(
    String(input.perInvestorLimitWon ?? ""),
  );
  const basis = String(input.basis ?? "").trim();
  if (!isValidWonAmount(perInvestorLimitWon)) {
    return { ok: false, message: "청약한도를 원 단위로 입력해 주세요." };
  }
  if (basis === "" || basis.length > BASIS_MAX_LENGTH) {
    return {
      ok: false,
      message: `설정 근거를 ${BASIS_MAX_LENGTH}자 이내로 입력해 주세요.`,
    };
  }
  return run(id, () =>
    saveSubscriptionLimit(id, { perInvestorLimitWon, basis }, currentUser.name),
  );
}

export async function checkSubscriptionAction(
  id: string,
  input: {
    investorType: InvestorType;
    alreadySubscribedUnits: string;
    requestedUnits: string;
  },
): Promise<SubscriptionCheckResult> {
  if (!(await hasValidSession()))
    return {
      allowed: false,
      code: "COMMON-002",
      reason: SESSION_EXPIRED_MESSAGE,
    };
  if (!isOneOf(["INDIVIDUAL", "CORPORATE"] as const, input.investorType)) {
    return {
      allowed: false,
      code: "SUB-400",
      reason: "투자자 유형을 선택해 주세요.",
    };
  }
  const alreadySubscribedUnits = String(input.alreadySubscribedUnits ?? "");
  const requestedUnits = String(input.requestedUnits ?? "");
  if (
    !COUNT_PATTERN.test(alreadySubscribedUnits) ||
    !COUNT_PATTERN.test(requestedUnits)
  ) {
    return {
      allowed: false,
      code: "SUB-400",
      reason: "좌수는 0 이상의 정수로 입력해 주세요.",
    };
  }
  try {
    return checkSubscription(id, {
      investorType: input.investorType,
      alreadySubscribedUnits,
      requestedUnits,
    });
  } catch (error) {
    if (error instanceof ProductRuleError)
      return { allowed: false, code: error.code, reason: error.message };
    throw error;
  }
}
