export type ActionResult = { ok: true } | { ok: false; message: string };

export interface AuditStamp {
  updatedBy: string;
  updatedAt: string;
}

/** SEC-012 발행 조건. 금액은 원 단위, 좌수는 1좌 단위 정수 문자열이다. */
export interface OfferingTerms extends AuditStamp {
  totalAmountWon: string;
  unitPriceWon: string;
  units: string;
  minSuccessRatePercent: string;
  minUnits: string;
}

export interface OfferingTermsInput {
  totalAmountWon: string;
  unitPriceWon: string;
  units: string;
  minSuccessRatePercent: string;
  minUnits: string;
}

export const DISTRIBUTION_BASES = [
  "REVENUE",
  "OPERATING_PROFIT",
  "NET_PROFIT",
] as const;
export type DistributionBasis = (typeof DISTRIBUTION_BASES)[number];
export const DISTRIBUTION_BASIS_LABELS: Record<DistributionBasis, string> = {
  REVENUE: "사업 매출 기준",
  OPERATING_PROFIT: "사업 영업이익 기준",
  NET_PROFIT: "사업 순이익 기준",
};

export const SETTLEMENT_CYCLES = ["QUARTERLY", "SEMIANNUAL", "ANNUAL"] as const;
export type SettlementCycle = (typeof SETTLEMENT_CYCLES)[number];
export const SETTLEMENT_CYCLE_LABELS: Record<SettlementCycle, string> = {
  QUARTERLY: "분기",
  SEMIANNUAL: "반기",
  ANNUAL: "연 1회",
};

/** SEC-013 공동사업 구조. 비율은 basis point(0.01%) 문자열이다. */
export interface JointVentureStructure extends AuditStamp {
  operator: string;
  distributionBasis: DistributionBasis;
  settlementCycle: SettlementCycle;
  companyShareBp: string;
  investorShareBp: string;
  description: string;
}

export type JointVentureStructureInput = Omit<
  JointVentureStructure,
  keyof AuditStamp
> & {
  confirmsJointBusiness: boolean;
  confirmsProfitAttribution: boolean;
};

/** SEC-014 일반투자자 1인당 청약한도(원). */
export interface SubscriptionLimit extends AuditStamp {
  perInvestorLimitWon: string;
  basis: string;
}

export interface ProductSettings {
  applicationId: string;
  /** 증권신고서 제출 등으로 설정을 바꿀 수 없을 때 그 사유 */
  lockedReason?: string;
  terms?: OfferingTerms;
  structure?: JointVentureStructure;
  subscriptionLimit?: SubscriptionLimit;
}

export type InvestorType = "INDIVIDUAL" | "CORPORATE";

export const INVESTOR_TYPE_LABELS: Record<InvestorType, string> = {
  INDIVIDUAL: "개인 일반투자자",
  CORPORATE: "법인 투자자",
};

export interface SubscriptionCheckInput {
  investorType: InvestorType;
  alreadySubscribedUnits: string;
  requestedUnits: string;
}

export type SubscriptionCheckResult =
  | { allowed: true; amountWon: string; remainingWon: string }
  | { allowed: false; code: string; reason: string };
