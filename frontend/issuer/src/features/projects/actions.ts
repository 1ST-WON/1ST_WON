import { useMutation, useQueryClient } from "@tanstack/react-query";
import { issuerApi } from "@/shared/api/browser-auth";
import { isMockMode } from "@/shared/config/env";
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
    onSuccess: async () => {
      key.renew();
      await client.invalidateQueries();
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

export function useSubmitReport() {
  const key = useIdempotencyKey();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      actualRevenue: string;
      actualCost: string;
      progress: string;
    }) => {
      const created = await unwrap(
        issuerApi.POST(
          "/api/v1/issuer/distribution-rounds/{roundId}/performance-reports",
          {
            params: {
              path: { roundId: MOCK_ID },
              header: { "Idempotency-Key": key.current() },
            },
            body: input,
          },
        ),
      );
      return unwrap(
        issuerApi.POST("/api/v1/issuer/performance-reports/{reportId}/submit", {
          params: {
            path: { reportId: created.reportId },
            header: { "Idempotency-Key": `${key.current()}-submit` },
          },
        }),
      );
    },
    onSuccess: async () => {
      key.renew();
      await client.invalidateQueries();
    },
  });
}

export function useRequestPayment() {
  return useAction((_: void, key) =>
    unwrap(
      issuerApi.POST(
        "/api/v1/issuer/distribution-rounds/{roundId}/payment-requests",
        {
          params: {
            path: { roundId: MOCK_ID },
            header: { "Idempotency-Key": key },
          },
          body: { fundingConfirmed: true },
        },
      ),
    ),
  );
}
