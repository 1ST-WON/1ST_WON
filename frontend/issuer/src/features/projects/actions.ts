import { useMutation, useQueryClient } from "@tanstack/react-query";
import { issuerApi } from "@/shared/api/browser-auth";
import { ApiError } from "@/shared/api/errors";
import { isMockMode } from "@/shared/config/env";
import {
  isSameIssuerSession,
  rememberIssuerSession,
} from "@/shared/api/sessionGuard";
import { unwrap, useIdempotencyKey } from "./api";

// 아래 동작들은 명세에서 경로 ID가 정수(int64)로 정의된 /issuer/* 경로다.
// 프로젝트·증권 ID는 UUID라서 실서버에는 연결할 수 없고, 연결 가능해질 때까지 mock 모드에서만 쓴다.
export const ISSUER_ACTIONS_ENABLED = isMockMode;
const MOCK_ID = 1;

function useAction<TInput, TOutput>(
  run: (input: TInput, key: string) => Promise<TOutput>,
) {
  const key = useIdempotencyKey();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) => run(input, key.current()),
    onMutate: rememberIssuerSession,
    onSuccess: async (_data, _input, started) => {
      key.renew();
      if (!isSameIssuerSession(started)) return;
      await client.invalidateQueries();
    },
    // 상태·버전 충돌로 거절되면 최신 값으로 다시 요청하므로, 같은 키에 다른 본문이 가지 않게 키를 바꾼다.
    onError: (error) => {
      if (
        error instanceof ApiError &&
        error.status >= 409 &&
        error.status <= 422
      )
        key.renew();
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

export function useApplyIssuance() {
  return useAction((_: void, key) =>
    unwrap(
      issuerApi.POST(
        "/api/v1/issuer/projects/{projectId}/issuance-applications",
        {
          params: {
            path: { projectId: MOCK_ID },
            header: { "Idempotency-Key": key },
          },
          body: { reviewId: MOCK_ID },
        },
      ),
    ),
  );
}

export function useConsentContract() {
  return useAction((_: void, key) =>
    unwrap(
      issuerApi.POST("/api/v1/issuer/contracts/{contractVersionId}/consents", {
        params: {
          path: { contractVersionId: MOCK_ID },
          header: { "Idempotency-Key": key },
        },
        body: { accepted: true },
      }),
    ),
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
