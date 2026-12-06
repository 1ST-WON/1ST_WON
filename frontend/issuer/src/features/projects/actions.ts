import { useMutation, useQueryClient } from "@tanstack/react-query";
import { issuerApi } from "@/shared/api/browser-auth";
import { ApiError } from "@/shared/api/errors";
import {
  isSameIssuerSession,
  rememberIssuerSession,
} from "@/shared/api/sessionGuard";
import { unwrap, useIdempotencyKey } from "./api";

export const VERSION_CONFLICT = "COMMON-005";
export const KEY_REUSED = "COMMON-006";
export const BUSINESS_RULE = "COMMON-007";

// 최신 상태를 다시 받아 사용자가 다시 누르는 요청은 새 의도라서 키를 바꾼다.
// 네트워크 오류·일시 장애는 같은 요청을 다시 보내는 것이라 키를 유지한다.
const RENEW_KEY_ON = new Set([VERSION_CONFLICT, KEY_REUSED, BUSINESS_RULE]);

export function errorCode(error: unknown) {
  return error instanceof ApiError ? error.code : null;
}

// refreshAfter: false는 성공 뒤 조회를 한꺼번에 다시 받지 않는다. 202 뒤 반영을 재조회로 따로 확인하는 동작에 쓴다.
function useAction<TInput, TOutput>(
  run: (input: TInput, key: string) => Promise<TOutput>,
  { refreshAfter = true }: { refreshAfter?: boolean } = {},
) {
  const key = useIdempotencyKey();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) => run(input, key.current()),
    onMutate: rememberIssuerSession,
    onSuccess: async (_data, _input, started) => {
      key.renew();
      if (!isSameIssuerSession(started) || !refreshAfter) return;
      // 기다리지 않는다. 화면의 성공 콜백(재조회 시작)이 202 수신 직후에 돌게 한다.
      void client.invalidateQueries();
    },
    onError: (error) => {
      if (RENEW_KEY_ON.has(errorCode(error) ?? "")) key.renew();
    },
  });
}

export function useRequestReview(projectId: string) {
  return useAction((documentIds: string[], key) =>
    unwrap(
      issuerApi.POST("/api/v1/projects/{id}/review-requests", {
        params: { path: { id: projectId }, header: { "Idempotency-Key": key } },
        body: { documentIds },
      }),
    ),
  );
}

export function useSubmitSupplement(projectId: string) {
  return useAction((input: { reviewId: string; documentIds: string[] }, key) =>
    unwrap(
      issuerApi.POST("/api/v1/projects/{id}/review-supplements", {
        params: { path: { id: projectId }, header: { "Idempotency-Key": key } },
        body: input,
      }),
    ),
  );
}

export type IssuanceApplicationInput = {
  reviewId: string;
  desiredQuantity: string;
  desiredUnitPrice: string;
};

export function useApplyIssuance(projectId: string) {
  return useAction((input: IssuanceApplicationInput, key) =>
    unwrap(
      issuerApi.POST("/api/v1/projects/{id}/issuance-applications", {
        params: { path: { id: projectId }, header: { "Idempotency-Key": key } },
        body: input,
      }),
    ),
  );
}

export function useAcceptContract() {
  return useAction(
    (input: { contractId: string; version: number }, key) =>
      unwrap(
        issuerApi.POST("/api/v1/contracts/{id}/acceptances", {
          params: {
            path: { id: input.contractId },
            header: { "Idempotency-Key": key },
          },
          body: { version: input.version },
        }),
      ),
    { refreshAfter: false },
  );
}

export function useRejectContract() {
  return useAction(
    (input: { contractId: string; version: number; reason?: string }, key) =>
      unwrap(
        issuerApi.POST("/api/v1/contracts/{id}/rejections", {
          params: {
            path: { id: input.contractId },
            header: { "Idempotency-Key": key },
          },
          body: { version: input.version, reason: input.reason },
        }),
      ),
    { refreshAfter: false },
  );
}

export function useSubmitReport(projectId: string) {
  return useAction(
    (
      input: {
        periodStart: string;
        periodEnd: string;
        documentIds: string[];
        summary: string;
      },
      key,
    ) =>
      unwrap(
        issuerApi.POST("/api/v1/projects/{id}/performance-reports", {
          params: {
            path: { id: projectId },
            header: { "Idempotency-Key": key },
          },
          body: input,
        }),
      ),
  );
}

export function useRequestPayment() {
  return useAction((input: { roundId: string; expectedVersion: number }, key) =>
    unwrap(
      issuerApi.POST("/api/v1/distributions/{id}/payout-requests", {
        params: {
          path: { id: input.roundId },
          header: { "Idempotency-Key": key },
        },
        body: { expectedVersion: input.expectedVersion },
      }),
    ),
  );
}
