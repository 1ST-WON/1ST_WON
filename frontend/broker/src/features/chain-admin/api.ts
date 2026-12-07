import { queryOptions } from "@tanstack/react-query";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import type { components, paths } from "@/shared/api/schema";

export type OnboardingAccount =
  components["schemas"]["InvestorOnboardingAccount"];
type OnboardingPage =
  paths["/api/v1/investor-onboarding/accounts"]["get"]["responses"][200]["content"]["application/json"];
export type OperationItem = components["schemas"]["ChainHistoryItem"];
export type OperationDetail =
  paths["/api/v1/chain-operations/{id}"]["get"]["responses"][200]["content"]["application/json"];

export const accountsKey = ["broker-onboarding-accounts"] as const;
export const operationsKey = ["broker-chain-operations"] as const;
export const sepoliaChainId = 11155111;

export function securityChoices(page: number) {
  return queryOptions({
    queryKey: ["chain-admin-security-choices", page],
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/securities", {
          signal,
          params: { query: { page, size: 20 } },
        }),
      ),
  });
}

export function securityChoice(id: string) {
  return queryOptions({
    queryKey: ["broker-securities", id],
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/securities/{id}", {
          signal,
          params: { path: { id } },
        }),
      ),
  });
}

export function onboardingAccounts(
  securityId: string,
  stage: OnboardingAccount["stage"] | undefined,
  page: number,
) {
  return queryOptions<OnboardingPage>({
    queryKey: [...accountsKey, "list", securityId, stage, page],
    refetchInterval: (query) =>
      query.state.data?.items.some((item) => item.stage === "IDENTITY_PENDING")
        ? 5000
        : false,
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/investor-onboarding/accounts", {
          signal,
          params: {
            query: {
              securityId: securityId || undefined,
              stage,
              page,
              size: 15,
            },
          },
        }),
      ),
  });
}

export function onboardingAccount(accountId: string, securityId: string) {
  return queryOptions<OnboardingAccount>({
    queryKey: [...accountsKey, "detail", accountId, securityId],
    refetchInterval: (query) =>
      query.state.data?.stage === "IDENTITY_PENDING" ? 5000 : false,
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/investor-onboarding/accounts/{id}", {
          signal,
          params: {
            path: { id: accountId },
            query: { securityId: securityId || undefined },
          },
        }),
      ),
  });
}

export function chainOperations(
  securityId: string,
  operationType: string,
  status: string,
  page: number,
) {
  return queryOptions({
    queryKey: [
      ...operationsKey,
      "list",
      securityId,
      operationType,
      status,
      page,
    ],
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/chain-operations", {
          signal,
          params: {
            query: {
              securityId: securityId || undefined,
              operationType: operationType || undefined,
              status: status || undefined,
              page,
              size: 20,
            },
          },
        }),
      ),
  });
}

export function chainOperation(id: string) {
  return queryOptions({
    queryKey: [...operationsKey, "detail", id],
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/chain-operations/{id}", {
          signal,
          params: { path: { id } },
        }),
      ),
  });
}

export function chainAttempt(txHash: string) {
  return queryOptions({
    queryKey: [...operationsKey, "hash", txHash],
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/chain-transaction-attempts/{txHash}", {
          signal,
          params: { path: { txHash } },
        }),
      ),
  });
}
