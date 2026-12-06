import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import type { components, operations } from "@/shared/api/schema";

type ListQuery = NonNullable<
  operations["listIssuanceApplications"]["parameters"]["query"]
>;
export type IssuanceRequestStatus = NonNullable<ListQuery["status"]>;
export type IssuanceDecision =
  components["schemas"]["IssuanceApplicationDecisionRequest"];

export async function listIssuanceRequests(
  query: ListQuery,
  signal: AbortSignal,
) {
  return requireData(
    await brokerApi.GET("/api/v1/issuance-applications", {
      params: { query },
      signal,
    }),
  );
}

export async function decideIssuanceRequest(
  id: string,
  key: string,
  body: IssuanceDecision,
) {
  return requireData(
    await brokerApi.POST("/api/v1/issuance-applications/{id}/decisions", {
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body,
    }),
  );
}
