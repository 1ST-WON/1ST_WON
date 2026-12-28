import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import type { components, operations } from "@/shared/api/schema";

export type ReviewDetailData =
  operations["getProjectReview"]["responses"][200]["content"]["application/json"];
export type ReviewStatus = ReviewDetailData["status"];
type ReviewListQuery = operations["listProjectReviews"]["parameters"]["query"];
type Decision = components["schemas"]["ProjectReviewDecisionRequest"];
type Supplement = components["schemas"]["ProjectReviewSupplementRequest"];

export type ReviewAction =
  | { kind: "decision"; body: Decision }
  | { kind: "supplement"; body: Supplement };

export const reviewListKey = ["project-reviews"] as const;
export const reviewDetailKey = (id: string) => ["project-review", id] as const;

export const reviewStatusLabels: Record<ReviewStatus, string> = {
  RECEIVED: "접수",
  UNDER_REVIEW: "심사 중",
  SUPPLEMENT_REQUIRED: "보완 요청",
  APPROVED: "승인",
  REJECTED: "반려",
};

export const documentTypeLabels: Record<
  Supplement["missingDocumentTypes"][number],
  string
> = {
  BUSINESS_PLAN: "사업계획서",
  COST_ESTIMATE: "비용 산출 자료",
  CONTRACT: "계약서",
  OTHER: "기타",
};

export function canDecideReview(review: ReviewDetailData) {
  const link = review._links?.decide;
  return (
    link?.method === "POST" &&
    link.href === `/api/v1/project-reviews/${review.reviewId}/decisions`
  );
}

export async function listReviews(query: ReviewListQuery, signal: AbortSignal) {
  const list = (query: ReviewListQuery) =>
    brokerApi.GET("/api/v1/project-reviews", { params: { query }, signal });
  const result = await list(query);
  if (query?.includeProject && result.response.status >= 500) {
    return requireData(await list({ ...query, includeProject: false }));
  }
  return requireData(result);
}

export async function getReview(
  id: string,
  signal: AbortSignal,
  includeProject = false,
) {
  const detail = (withProject: boolean) =>
    brokerApi.GET("/api/v1/project-reviews/{id}", {
      params: { path: { id }, query: { includeProject: withProject } },
      signal,
    });
  const result = await detail(includeProject);
  if (
    includeProject &&
    (result.response.status === 404 || result.response.status >= 500)
  ) {
    return requireData(await detail(false));
  }
  return requireData(result);
}

export async function diagnoseProjectRisk(id: string) {
  return requireData(
    await brokerApi.POST("/api/v1/project-reviews/{id}/risk-diagnosis", {
      params: { path: { id } },
    }),
  );
}

export async function getReviewDocumentPdf(id: string, documentId: string) {
  return requireData(
    await brokerApi.GET(
      "/api/v1/project-reviews/{id}/documents/{documentId}/file",
      {
        params: { path: { id, documentId } },
        parseAs: "blob",
      },
    ),
  );
}

export async function submitReview(
  id: string,
  key: string,
  action: ReviewAction,
) {
  const params = { path: { id }, header: { "Idempotency-Key": key } };
  if (action.kind === "supplement") {
    return requireData(
      await brokerApi.POST("/api/v1/project-reviews/{id}/supplement-requests", {
        params,
        body: action.body,
      }),
    );
  }
  return requireData(
    await brokerApi.POST("/api/v1/project-reviews/{id}/decisions", {
      params,
      body: action.body,
    }),
  );
}
