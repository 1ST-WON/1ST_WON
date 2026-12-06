import { useEffect, useRef, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { issuerApi } from "@/shared/api/browser-auth";
import { ApiError, toApiError } from "@/shared/api/errors";
import {
  isSameIssuerSession,
  rememberIssuerSession,
} from "@/shared/api/sessionGuard";
import type { paths } from "@/shared/api/schema";
import type { DocType } from "./labels";

const PAGE_SIZE = 20;
const NOT_FOUND = 404;

type Result<T> = { data?: T; error?: unknown; response: Response };

export async function unwrap<T>(request: Promise<Result<T>>): Promise<T> {
  const { data, error, response } = await request;
  if (data === undefined) throw toApiError(response, error);
  return data;
}

// 아직 생기지 않은 단계는 404로 온다. 그때는 "아직 없음"으로 다룬다.
export async function unwrapOrNull<T>(
  request: Promise<Result<T>>,
): Promise<T | null> {
  const { data, error, response } = await request;
  if (data !== undefined) return data;
  if (response.status === NOT_FOUND) return null;
  throw toApiError(response, error);
}

export function useIdempotencyKey() {
  const ref = useRef(crypto.randomUUID());
  return {
    current: () => ref.current,
    renew: () => (ref.current = crypto.randomUUID()),
  };
}

// 아래 fetch 함수는 캐시를 거치지 않고 재시도도 하지 않는다. 202 뒤 자동 재조회는 이것으로 묻고,
// 반영이 확인되면 그때 해당 조회를 무효화한다. 일시 오류가 화면의 마지막 값을 덮지 않게 하려는 것이다.
export const fetchProject = (projectId: string) =>
  unwrap(
    issuerApi.GET("/api/v1/projects/{id}", {
      params: { path: { id: projectId } },
    }),
  );

export const fetchReviews = (projectId: string) =>
  unwrap(
    issuerApi.GET("/api/v1/projects/{id}/reviews", {
      params: {
        path: { id: projectId },
        query: { page: 0, size: PAGE_SIZE },
      },
    }),
  );

export const fetchContract = (projectId: string) =>
  unwrapOrNull(
    issuerApi.GET("/api/v1/projects/{id}/contracts", {
      params: { path: { id: projectId } },
    }),
  );

export const fetchPerformanceReports = (projectId: string) =>
  unwrap(
    issuerApi.GET("/api/v1/projects/{id}/performance-reports", {
      params: {
        path: { id: projectId },
        query: { page: 0, size: PAGE_SIZE },
      },
    }),
  );

export const fetchDistributions = (securityId: string) =>
  unwrap(
    issuerApi.GET("/api/v1/securities/{id}/distributions", {
      params: { path: { id: securityId }, query: { page: 0, size: PAGE_SIZE } },
    }),
  );

export function useProject(projectId: string) {
  return useQuery({
    queryKey: ["project", projectId],
    queryFn: () => fetchProject(projectId),
  });
}

export function useReviews(projectId: string) {
  return useQuery({
    queryKey: ["reviews", projectId],
    queryFn: () => fetchReviews(projectId),
  });
}

export function useValuations(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["valuations", projectId],
    enabled,
    queryFn: () =>
      unwrap(
        issuerApi.GET("/api/v1/projects/{id}/valuations", {
          params: {
            path: { id: projectId },
            query: { page: 0, size: PAGE_SIZE },
          },
        }),
      ),
  });
}

function enabledQuery<T>(
  key: QueryKey,
  id: string | null | undefined,
  load: (id: string) => Promise<T>,
) {
  return {
    queryKey: [...key, id],
    enabled: Boolean(id),
    queryFn: () => load(id ?? ""),
  };
}

// 발행 신청 뒤 증권사가 계약을 등록하기 전에는 404다. 그때는 "아직 계약 없음"으로 다룬다.
export function useContract(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["contract", projectId],
    enabled,
    queryFn: () => fetchContract(projectId),
  });
}

export function useOffering(offeringId: string | null | undefined) {
  return useQuery(
    enabledQuery(["offering"], offeringId, (id) =>
      unwrapOrNull(
        issuerApi.GET("/api/v1/offerings/{id}", { params: { path: { id } } }),
      ),
    ),
  );
}

// 투자자가 5명 이상 모인 날부터 공개되므로 빈 목록은 "아직 공개할 추이 없음"이다.
export function useSubscriptionTrends(offeringId: string | null | undefined) {
  return useQuery(
    enabledQuery(["subscription-trends"], offeringId, (id) =>
      unwrap(
        issuerApi.GET("/api/v1/offerings/{id}/subscription-trends", {
          params: { path: { id } },
        }),
      ),
    ),
  );
}

export function useAllocation(offeringId: string | null | undefined) {
  return useQuery(
    enabledQuery(["allocation"], offeringId, (id) =>
      unwrapOrNull(
        issuerApi.GET("/api/v1/offerings/{id}/allocation-results", {
          params: { path: { id } },
        }),
      ),
    ),
  );
}

export function useIssuance(securityId: string | null | undefined) {
  return useQuery(
    enabledQuery(["issuance"], securityId, (id) =>
      unwrapOrNull(
        issuerApi.GET("/api/v1/securities/{id}/issuance-results", {
          params: { path: { id } },
        }),
      ),
    ),
  );
}

export function useFundingSettlement(securityId: string | null | undefined) {
  return useQuery(
    enabledQuery(["funding"], securityId, (id) =>
      unwrapOrNull(
        issuerApi.GET("/api/v1/securities/{id}/funding-settlements", {
          params: { path: { id } },
        }),
      ),
    ),
  );
}

const fetchSecurityOverview = (id: string) =>
  unwrapOrNull(
    issuerApi.GET("/api/v1/securities/{id}/overview", {
      params: { path: { id } },
    }),
  );

// 홈·사이드바·사업 목록의 분류와 증권 탭이 같은 캐시를 쓰도록 키를 한 곳에서 만든다.
export const securityOverviewQuery = (securityId: string | null | undefined) =>
  enabledQuery(["overview"], securityId, fetchSecurityOverview);

export function useSecurityOverview(securityId: string | null | undefined) {
  return useQuery(securityOverviewQuery(securityId));
}

export function useTradingSummary(securityId: string | null | undefined) {
  return useQuery(
    enabledQuery(["trading"], securityId, (id) =>
      unwrapOrNull(
        issuerApi.GET("/api/v1/securities/{id}/trading-summary", {
          params: { path: { id } },
        }),
      ),
    ),
  );
}

export function usePerformanceReports(projectId: string) {
  return useQuery({
    queryKey: ["performance-reports", projectId],
    queryFn: () => fetchPerformanceReports(projectId),
  });
}

export function useRightsEvents(securityId: string | null | undefined) {
  return useQuery(
    enabledQuery(["rights-events"], securityId, (id) =>
      unwrap(
        issuerApi.GET("/api/v1/securities/{id}/rights-events", {
          params: { path: { id }, query: { page: 0, size: PAGE_SIZE } },
        }),
      ),
    ),
  );
}

export function useDistributions(securityId: string | null | undefined) {
  return useQuery(
    enabledQuery(["distributions"], securityId, fetchDistributions),
  );
}

export function useCloseout(securityId: string | null | undefined) {
  return useQuery(
    enabledQuery(["closeout"], securityId, (id) =>
      unwrapOrNull(
        issuerApi.GET("/api/v1/securities/{id}/closeout", {
          params: { path: { id } },
        }),
      ),
    ),
  );
}

// 모의 시뮬레이터가 단계를 넘기면 화면 데이터를 한꺼번에 다시 받는다.
export function useRefreshAll() {
  const client = useQueryClient();
  return () => client.invalidateQueries();
}

export type UploadedDoc = {
  documentId: string;
  documentType: string;
  fileName: string;
  size: number;
  uploadedAt: string;
};

// 서류 목록 조회 API가 명세에 없어서 올린 서류는 이 브라우저 탭에만 기억한다.
export function useUploadedDocs(projectId: string) {
  const key = `issuer.docs.${projectId}`;
  const [docs, setDocs] = useState<UploadedDoc[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) ?? "[]") as UploadedDoc[];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    sessionStorage.setItem(key, JSON.stringify(docs));
  }, [key, docs]);
  return { docs, add: (doc: UploadedDoc) => setDocs((prev) => [...prev, doc]) };
}

export type ProjectDocument =
  paths["/api/v1/projects/{id}/documents"]["get"]["responses"][200]["content"]["application/json"]["items"][number];

export function useProjectDocuments(projectId: string) {
  return useQuery({
    queryKey: ["project-documents", projectId],
    queryFn: async () =>
      (
        await unwrap(
          issuerApi.GET("/api/v1/projects/{id}/documents", {
            params: { path: { id: projectId } },
          }),
        )
      ).items,
  });
}

export function useUploadDocument(
  projectId: string,
  onDone: (doc: UploadedDoc) => void,
) {
  const client = useQueryClient();
  const key = useIdempotencyKey();
  return useMutation({
    mutationFn: async (input: { file: File; documentType: DocType }) => {
      const form = new FormData();
      form.append("file", input.file);
      form.append("documentType", input.documentType);
      const res = await unwrap(
        issuerApi.POST("/api/v1/projects/{id}/documents", {
          params: {
            path: { id: projectId },
            header: { "Idempotency-Key": key.current() },
          },
          body: { file: "", documentType: input.documentType },
          bodySerializer: () => form,
        }),
      );
      return { res, input };
    },
    onMutate: rememberIssuerSession,
    onSuccess: ({ res, input }, _variables, started) => {
      key.renew();
      if (!isSameIssuerSession(started)) return;
      void client.invalidateQueries({
        queryKey: ["project-documents", projectId],
      });
      onDone({
        documentId: res.documentId,
        documentType: res.documentType,
        fileName: input.file.name,
        size: input.file.size,
        uploadedAt: res.uploadedAt,
      });
    },
  });
}

export function messageOf(error: unknown) {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : "요청을 처리하지 못했어요.";
}

export type { QueryKey };
