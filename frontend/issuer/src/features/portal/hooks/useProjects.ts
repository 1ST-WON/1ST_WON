import {
  useCompany,
  useCompanyNotFound,
} from "@/features/company/hooks/useCompany";
import { allPages } from "@/shared/api/allPages";
import { useQueries, useQuery } from "@tanstack/react-query";
import { issuerApi } from "@/shared/api/browser-auth";
import { toApiError } from "@/shared/api/errors";
import type { components, paths } from "@/shared/api/schema";
import { securityOverviewQuery } from "@/features/projects/api";

export type ProjectSummary = components["schemas"]["ProjectSummaryResponse"];
type Lifecycle = components["schemas"]["SecurityLifecycleStatus"];
export type SecurityOverview =
  paths["/api/v1/securities/{id}/overview"]["get"]["responses"][200]["content"]["application/json"];

const PAGE_SIZE = 20;

export function useProjects() {
  const companyId = useCompany()?.companyId;
  const query = useQuery({
    enabled: Boolean(companyId),
    queryKey: ["projects", companyId, PAGE_SIZE],
    queryFn: () =>
      allPages(async (page) => {
        const { data, error, response } = await issuerApi.GET(
          "/api/v1/projects",
          { params: { query: { page, size: PAGE_SIZE, companyId } } },
        );
        if (!data) throw toApiError(response, error);
        return data;
      }),
  });
  useCompanyNotFound(companyId, query.error);
  return query;
}

// 사업 상태 IN_PROGRESS·COMPLETED는 백엔드가 주지 않는다. 증권이 생긴 사업만 증권 상태를 한 번씩 묻고,
// 그 조회가 실패하거나 아직이면 운영 중으로 둔다(홈 전체를 오류로 만들지 않으려는 것이다).
export function useProjectBoard() {
  const query = useProjects();
  const items = query.data?.items ?? [];
  const securityIds = items.flatMap((p) =>
    p.securityId ? [p.securityId] : [],
  );
  const overviews = useQueries({
    queries: securityIds.map((id) => securityOverviewQuery(id)),
  });
  const overviewOf = new Map<string, SecurityOverview | null | undefined>(
    securityIds.map((id, index) => [id, overviews[index]?.data]),
  );
  const lifecycleOf = (securityId: string) =>
    overviewOf.get(securityId)?.lifecycleStatus;
  return {
    query,
    groups: groupProjects(items, lifecycleOf),
    overviewOf: (securityId: string | null) =>
      securityId ? overviewOf.get(securityId) : undefined,
  };
}

export function groupProjects(
  projects: ProjectSummary[],
  lifecycleOf: (securityId: string) => Lifecycle | undefined,
) {
  const isDone = (p: ProjectSummary) =>
    p.securityId !== null && lifecycleOf(p.securityId) === "EXTINGUISHED";
  return {
    live: projects.filter((p) => p.securityId !== null && !isDone(p)),
    done: projects.filter(isDone),
    prep: projects.filter((p) => p.securityId === null),
  };
}
