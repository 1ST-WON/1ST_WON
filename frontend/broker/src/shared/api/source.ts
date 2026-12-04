import { isBackendMode } from "./config";

/**
 * 화면(기능)별 데이터 출처 스위치.
 *
 * BACKEND_API_URL이 있어도, 백엔드가 만들어진 기능만 실제 API로 보내야 한다.
 * `BACKEND_FEATURES`에 켤 기능 이름을 쉼표로 적는다. 적지 않은 기능은 계속 임시 저장소를 쓴다.
 *
 *   BACKEND_API_URL=http://localhost:8080
 *   BACKEND_FEATURES=companies,applications     // 이 둘만 백엔드 호출
 *   BACKEND_FEATURES=*                          // 전부 백엔드 호출
 */
export const FEATURES = [
  "companies",
  "applications",
  "issuance-requests",
  "contracts",
  "offering-terms",
  "offering-publish",
  "filings",
  "registrations",
  "token-issuance",
  "subscription-status",
  "allocation-mgmt",
  "payment-refund",
  "payout",
  "listing-support",
  "order-management",
  "trade-settlement",
  "rights-ledger",
  "distribution",
  "business-closure",
  "ledger-issues",
] as const;

export type Feature = (typeof FEATURES)[number];

function enabledFeatures(): Set<string> {
  const raw = process.env.BACKEND_FEATURES?.trim() ?? "";
  return new Set(
    raw
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean),
  );
}

/** 이 기능이 실제 백엔드 API를 호출해야 하면 true, 임시 저장소를 쓰면 false */
export function usesBackend(feature: Feature): boolean {
  if (!isBackendMode()) return false;
  const enabled = enabledFeatures();
  return enabled.has("*") || enabled.has(feature);
}
