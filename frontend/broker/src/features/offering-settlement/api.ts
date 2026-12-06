import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import type { paths } from "@/shared/api/schema";
import type { PublicationDetail } from "@/features/offering-documents/api";

export type Settlement = NonNullable<PublicationDetail["settlement"]>;
export type Actions = NonNullable<Settlement["_links"]>;

type RegistrationDecision =
  paths["/api/v1/electronic-registrations/{id}/decisions"]["post"]["requestBody"]["content"]["application/json"];

export async function getSubscriptions(
  id: string,
  page: number,
  signal: AbortSignal,
) {
  return requireData(
    await brokerApi.GET("/api/v1/offerings/{id}/subscriptions", {
      params: { path: { id }, query: { page, size: 20 } },
      signal,
    }),
  );
}

export async function getIssuance(id: string, signal: AbortSignal) {
  return requireData(
    await brokerApi.GET("/api/v1/issuances/{id}", {
      params: { path: { id } },
      signal,
    }),
  );
}

export async function getManifest(id: string, signal: AbortSignal) {
  return requireData(
    await brokerApi.GET("/api/v1/issuances/{id}/manifest", {
      params: { path: { id } },
      signal,
    }),
  );
}

export async function allocate(
  id: string,
  key: string,
  expectedVersion: number,
) {
  return requireData(
    await brokerApi.POST("/api/v1/offerings/{id}/allocation-runs", {
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body: { expectedVersion },
    }),
  );
}

export async function settle(id: string, key: string, allocationRunId: string) {
  return requireData(
    await brokerApi.POST("/api/v1/offerings/{id}/payment-reconciliations", {
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body: { allocationRunId },
    }),
  );
}

export async function register(
  id: string,
  key: string,
  paymentSettlementId: string,
) {
  return requireData(
    await brokerApi.POST("/api/v1/offerings/{id}/electronic-registrations", {
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body: { paymentSettlementId },
    }),
  );
}

export async function decide(
  id: string,
  key: string,
  body: RegistrationDecision,
) {
  return requireData(
    await brokerApi.POST("/api/v1/electronic-registrations/{id}/decisions", {
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body,
    }),
  );
}

export async function issue(
  id: string,
  key: string,
  registrationId: string,
  allocationRunId: string,
) {
  return requireData(
    await brokerApi.POST("/api/v1/securities/{id}/issuances", {
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body: { registrationId, allocationRunId },
    }),
  );
}

export async function submitOwnerApproval(
  id: string,
  key: string,
  txHash: string,
) {
  return requireData(
    await brokerApi.POST("/api/v1/issuances/{id}/owner-approvals", {
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body: { txHash },
    }),
  );
}

export async function pay(id: string, key: string, issuanceId: string) {
  return requireData(
    await brokerApi.POST("/api/v1/securities/{id}/funding-payouts", {
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body: { issuanceId },
    }),
  );
}
