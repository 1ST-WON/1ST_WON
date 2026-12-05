import {
  amountForUnits,
  compareWon,
  formatUnits,
  formatWon,
  unitsForAmount,
} from "@/shared/lib/money";
import { FULL_BP, formatBp, isValidBp } from "@/shared/lib/percent";
import {
  appendHistory,
  getApplication,
  listApprovedApplications,
} from "@/features/applications/store";
import type { Application } from "@/features/applications/types";
import {
  exampleSubscriptionLimit,
  isValidSuccessRate,
  minUnitsFor,
} from "./rules";
import {
  DISTRIBUTION_BASIS_LABELS,
  type JointVentureStructureInput,
  type OfferingTermsInput,
  type ProductSettings,
  type SubscriptionCheckInput,
  type SubscriptionCheckResult,
} from "./types";

export class ProductRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** 증권신고서 제출 후 상품 설정을 잠글 때의 안내 문구 */
export const FILING_LOCK_REASON =
  "증권신고서가 제출되어 상품 설정을 바꿀 수 없습니다. 정정 요구를 받은 경우에만 수정할 수 있습니다.";

const globalStore = globalThis as typeof globalThis & {
  __productStoreV2?: Map<string, ProductSettings>;
};

interface SeedProduct {
  applicationId: string;
  investorShareBp: string;
  settlementCycle: "QUARTERLY" | "SEMIANNUAL" | "ANNUAL";
  description: string;
}

// 발행·공시와 청약·배정 예시 데이터에서 두 상품은 증권신고서 효력이 발생한 상태다.
const SEED_PRODUCTS: SeedProduct[] = [
  {
    applicationId: "APP-2611-0001",
    investorShareBp: "4000",
    settlementCycle: "QUARTERLY",
    description:
      "진단 키트 판매 매출의 40%를 투자자 몫으로 분기마다 정산합니다.",
  },
  {
    applicationId: "APP-2611-0003",
    investorShareBp: "4000",
    settlementCycle: "SEMIANNUAL",
    description:
      "비건 간편식 판매 매출의 40%를 투자자 몫으로 반기마다 정산합니다.",
  },
  {
    applicationId: "APP-2611-0020",
    investorShareBp: "4000",
    settlementCycle: "ANNUAL",
    description:
      "앨범 발매 후 음원·음반 판매와 공연·콘텐츠 수익의 40%를 투자자 몫으로 사업 종료 후 정산합니다.",
  },
];

function seedSettings(): Map<string, ProductSettings> {
  const seeded = new Map<string, ProductSettings>();
  const stamp = { updatedBy: "박심사", updatedAt: "2026-11-08T02:00:00Z" };
  for (const seed of SEED_PRODUCTS) {
    const application = getApplication(seed.applicationId);
    if (!application) continue;
    const { targetAmountWon, unitPriceWon, minSuccessRatePercent } =
      application.offer;
    const units = unitsForAmount(targetAmountWon, unitPriceWon);
    if (!units) continue;
    seeded.set(application.id, {
      applicationId: application.id,
      terms: {
        totalAmountWon: targetAmountWon,
        unitPriceWon,
        units,
        minSuccessRatePercent,
        minUnits: minUnitsFor(units, minSuccessRatePercent),
        ...stamp,
      },
      structure: {
        operator: application.company.name,
        distributionBasis: "REVENUE",
        settlementCycle: seed.settlementCycle,
        companyShareBp: (
          BigInt(FULL_BP) - BigInt(seed.investorShareBp)
        ).toString(),
        investorShareBp: seed.investorShareBp,
        description: seed.description,
        ...stamp,
      },
      subscriptionLimit: {
        perInvestorLimitWon: exampleSubscriptionLimit(targetAmountWon),
        basis: "개인 누적 청약한도 30% (정수 좌 기준)",
        ...stamp,
      },
      lockedReason: FILING_LOCK_REASON,
    });
  }
  return seeded;
}

function store(): Map<string, ProductSettings> {
  globalStore.__productStoreV2 ??= seedSettings();
  return globalStore.__productStoreV2;
}

export interface Product {
  application: Application;
  settings: ProductSettings;
}

function settingsOf(applicationId: string): ProductSettings {
  const map = store();
  let settings = map.get(applicationId);
  if (!settings) {
    settings = { applicationId };
    map.set(applicationId, settings);
  }
  return settings;
}

/** 승인된 신청만 상품으로 다룬다. */
export function getProduct(applicationId: string): Product | undefined {
  const application = getApplication(applicationId);
  if (!application || application.status !== "APPROVED") return undefined;
  return { application, settings: settingsOf(applicationId) };
}

export function listProducts(): Product[] {
  return listApprovedApplications().map((application) => ({
    application,
    settings: settingsOf(application.id),
  }));
}

export function isProductReady(settings: ProductSettings): boolean {
  return Boolean(
    settings.terms && settings.structure && settings.subscriptionLimit,
  );
}

function mustGet(applicationId: string): Product {
  const product = getProduct(applicationId);
  if (!product) {
    throw new ProductRuleError(
      "PRD-404",
      "승인된 신청이 아니어서 상품을 설정할 수 없습니다.",
    );
  }
  return product;
}

function mustGetEditable(applicationId: string): Product {
  const product = mustGet(applicationId);
  if (product.settings.lockedReason) {
    throw new ProductRuleError("PRD-423", product.settings.lockedReason);
  }
  return product;
}

/** 발행·공시 단계가 상품 설정을 잠그거나(사유) 풀(undefined) 때 쓴다. */
export function setProductLock(
  applicationId: string,
  reason: string | undefined,
) {
  mustGet(applicationId).settings.lockedReason = reason;
}

function stamp(actor: string) {
  return { updatedBy: actor, updatedAt: new Date().toISOString() };
}

export function saveOfferingTerms(
  applicationId: string,
  input: OfferingTermsInput,
  actor: string,
) {
  const { application, settings } = mustGetEditable(applicationId);
  const { offer, ipValuation } = application;

  if (ipValuation.status !== "APPROVED") {
    throw new ProductRuleError(
      "PRD-001",
      "승인된 IP 가치평가 결과가 없어 상품을 설정할 수 없습니다.",
    );
  }
  // 공모 목표금액은 사업 심사에서 확정한 승인 조달금액을 넘을 수 없다. 기업 희망 금액과는 별도로 관리한다.
  const approvedWon = application.approvedAmountWon ?? offer.targetAmountWon;
  if (compareWon(input.totalAmountWon, approvedWon) > 0) {
    throw new ProductRuleError(
      "PRD-002",
      "공모 목표 모집금액은 사업 심사에서 승인한 조달금액을 넘을 수 없습니다.",
    );
  }
  if (!isValidSuccessRate(input.minSuccessRatePercent)) {
    throw new ProductRuleError(
      "PRD-003",
      "최소 성립 비율은 시연 정책에 따라 100%여야 합니다.",
    );
  }
  if (
    amountForUnits(input.units, input.unitPriceWon) !== input.totalAmountWon
  ) {
    throw new ProductRuleError(
      "PRD-005",
      "모집총액이 좌수 × 1좌 금액과 맞지 않습니다.",
    );
  }
  if (
    input.minUnits !== minUnitsFor(input.units, input.minSuccessRatePercent)
  ) {
    throw new ProductRuleError(
      "PRD-006",
      "최소 성립 좌수가 모집 좌수 × 최소 성립 비율(올림)과 맞지 않습니다.",
    );
  }

  const limit = settings.subscriptionLimit;
  if (
    limit &&
    compareWon(limit.perInvestorLimitWon, input.totalAmountWon) > 0
  ) {
    throw new ProductRuleError(
      "PRD-007",
      "설정된 청약한도가 모집총액보다 큽니다. 청약한도를 먼저 조정해 주세요.",
    );
  }

  settings.terms = { ...input, ...stamp(actor) };
  appendHistory(
    applicationId,
    actor,
    "발행 조건 확정",
    `모집총액 ${formatWon(input.totalAmountWon)} · ${formatUnits(input.units)} · 최소 성립 ${formatUnits(input.minUnits)}`,
  );
}

export function saveJointVentureStructure(
  applicationId: string,
  input: JointVentureStructureInput,
  actor: string,
) {
  const { settings } = mustGetEditable(applicationId);

  if (!isValidBp(input.companyShareBp) || !isValidBp(input.investorShareBp)) {
    throw new ProductRuleError(
      "PRD-010",
      "수익배분 비율은 0~100% 사이로 입력해 주세요.",
    );
  }
  if (
    BigInt(input.companyShareBp) + BigInt(input.investorShareBp) !==
    BigInt(FULL_BP)
  ) {
    throw new ProductRuleError(
      "PRD-011",
      "기업 몫과 투자자 몫의 합계가 100%여야 합니다.",
    );
  }
  if (BigInt(input.investorShareBp) === BigInt(0)) {
    throw new ProductRuleError(
      "PRD-012",
      "투자자 몫이 0%이면 손익이 투자자에게 귀속되지 않습니다.",
    );
  }
  const confirmations: readonly unknown[] = [
    input.confirmsJointBusiness,
    input.confirmsProfitAttribution,
  ];
  if (!confirmations.every((confirmation) => confirmation === true)) {
    throw new ProductRuleError(
      "PRD-013",
      "투자계약증권 요건(공동사업·손익 귀속) 확인이 필요합니다.",
    );
  }

  settings.structure = {
    operator: input.operator,
    distributionBasis: input.distributionBasis,
    settlementCycle: input.settlementCycle,
    companyShareBp: input.companyShareBp,
    investorShareBp: input.investorShareBp,
    description: input.description,
    ...stamp(actor),
  };
  appendHistory(
    applicationId,
    actor,
    "공동사업 구조 등록",
    `${DISTRIBUTION_BASIS_LABELS[input.distributionBasis]} · 기업 ${formatBp(input.companyShareBp)} / 투자자 ${formatBp(input.investorShareBp)}`,
  );
}

export function saveSubscriptionLimit(
  applicationId: string,
  input: { perInvestorLimitWon: string; basis: string },
  actor: string,
) {
  const { settings } = mustGetEditable(applicationId);
  const terms = settings.terms;
  if (!terms) {
    throw new ProductRuleError(
      "PRD-020",
      "발행 조건(모집총액·1좌 금액)을 먼저 확정해 주세요.",
    );
  }
  if (compareWon(input.perInvestorLimitWon, terms.unitPriceWon) < 0) {
    throw new ProductRuleError(
      "PRD-021",
      "청약한도는 1좌 금액 이상이어야 합니다.",
    );
  }
  if (compareWon(input.perInvestorLimitWon, terms.totalAmountWon) > 0) {
    throw new ProductRuleError(
      "PRD-022",
      "청약한도는 모집총액을 넘을 수 없습니다.",
    );
  }

  settings.subscriptionLimit = { ...input, ...stamp(actor) };
  appendHistory(
    applicationId,
    actor,
    "청약한도 설정",
    `1인당 ${formatWon(input.perInvestorLimitWon)}`,
  );
}

/**
 * 청약 접수 시 서버 재검증. MTS 청약 입력 단계와 같은 규칙을 쓴다.
 * 조회만 하며 상태를 바꾸지 않는다.
 */
export function checkSubscription(
  applicationId: string,
  input: SubscriptionCheckInput,
): SubscriptionCheckResult {
  const { settings } = mustGet(applicationId);
  const { terms, subscriptionLimit } = settings;

  if (input.investorType !== "INDIVIDUAL") {
    return {
      allowed: false,
      code: "SUB-001",
      reason:
        "법인 투자자는 청약 대상이 아닙니다. 개인 일반투자자만 청약할 수 있습니다.",
    };
  }
  if (!terms || !subscriptionLimit) {
    return {
      allowed: false,
      code: "SUB-002",
      reason:
        "발행 조건 또는 청약한도가 설정되지 않아 청약을 받을 수 없습니다.",
    };
  }
  if (BigInt(input.requestedUnits) <= BigInt(0)) {
    return {
      allowed: false,
      code: "SUB-003",
      reason: "청약 좌수는 1좌 이상이어야 합니다.",
    };
  }

  const amountWon = amountForUnits(input.requestedUnits, terms.unitPriceWon);
  const totalWon = amountForUnits(
    (
      BigInt(input.alreadySubscribedUnits) + BigInt(input.requestedUnits)
    ).toString(),
    terms.unitPriceWon,
  );
  const limitWon = subscriptionLimit.perInvestorLimitWon;
  if (compareWon(totalWon, limitWon) > 0) {
    return {
      allowed: false,
      code: "SUB-004",
      reason: `1인당 청약한도 ${formatWon(limitWon)}를 초과합니다. (기존 청약 포함 ${formatWon(totalWon)})`,
    };
  }
  return {
    allowed: true,
    amountWon,
    remainingWon: (BigInt(limitWon) - BigInt(totalWon)).toString(),
  };
}
