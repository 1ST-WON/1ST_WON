import {
  useCompany,
  useCompanyNotFound,
} from "@/features/company/hooks/useCompany";
import { allPages } from "@/shared/api/allPages";
import { useQuery } from "@tanstack/react-query";
import { issuerApi } from "@/shared/api/browser-auth";
import { toApiError } from "@/shared/api/errors";
import type { components } from "@/shared/api/schema";

export type ProjectSummary = components["schemas"]["ProjectSummaryResponse"];

const PAGE_SIZE = 20;
const LIVE_STATUSES: ProjectSummary["status"][] = ["IN_PROGRESS"];
const DONE_STATUSES: ProjectSummary["status"][] = ["COMPLETED"];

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

export function groupProjects(projects: ProjectSummary[]) {
  return {
    live: projects.filter((p) => LIVE_STATUSES.includes(p.status)),
    done: projects.filter((p) => DONE_STATUSES.includes(p.status)),
    prep: projects.filter(
      (p) =>
        !LIVE_STATUSES.includes(p.status) && !DONE_STATUSES.includes(p.status),
    ),
  };
}
