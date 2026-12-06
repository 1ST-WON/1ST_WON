import {
  DistributionRuleError,
  approveReport,
  createRound,
  searchReports,
  submitReport,
} from "@/features/distribution/store";
import type {
  DistQuery,
  DistributionRound,
  PerformanceReport,
} from "@/features/distribution/types";

export const APPLICATION_ID = "APP-2611-0001";
export const ACTOR = "테스트 직원";
export const NOW = "2026-12-01T00:00:00.000Z";
export const RECORD_AT = "2026-12-01T00:00:00Z";

export interface RawState {
  reports: PerformanceReport[];
  rounds: DistributionRound[];
  payouts: Map<string, unknown>;
}

export function rawState(): RawState {
  searchReports({ page: 1, size: 1 });
  return (globalThis as unknown as { __distributionStoreV3: RawState })
    .__distributionStoreV3;
}

export function resetState(): RawState {
  const state = rawState();
  state.reports.length = 0;
  state.rounds.length = 0;
  state.payouts.clear();
  return state;
}

export function query(overrides: Partial<DistQuery> = {}): DistQuery {
  return { page: 1, size: 50, ...overrides };
}

export function submit(revenueWon = "30000000", costWon = "20000000") {
  return submitReport(
    {
      applicationId: APPLICATION_ID,
      revenueWon,
      costWon,
      summary: "사업 진행 현황",
      evidenceName: "증빙.pdf",
    },
    NOW,
  );
}

export function approved(): PerformanceReport {
  const report = submit();
  approveReport(report.id, ACTOR, NOW);
  return report;
}

export function calc(
  reportId: string,
  distributableAmount: string,
  recordAt = RECORD_AT,
) {
  return createRound({ reportId, recordAt, distributableAmount }, ACTOR, NOW);
}

export function failsWith(code: string) {
  return (error: unknown) =>
    error instanceof DistributionRuleError && error.code === code;
}
