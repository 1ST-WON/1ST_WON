import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  fetchProject,
  useContract,
  useDistributions,
  usePerformanceReports,
  useTradingSummary,
} from "@/features/projects/api";
import { Badge } from "@/features/projects/components/ui";
import type {
  ProjectSummary,
  SecurityOverview,
} from "@/features/portal/hooks/useProjects";
import { formatQuantity } from "@/shared/lib/money";
import { liveStage, prepStage } from "../stage";

const EMPTY = "-";

export function LiveProjectCard({
  project,
  overview,
}: {
  project: ProjectSummary;
  overview: SecurityOverview | null | undefined;
}) {
  const trading = useTradingSummary(project.securityId);
  const rounds = useDistributions(project.securityId);
  const reports = usePerformanceReports(project.projectId);
  const stage = liveStage(
    overview?.lifecycleStatus,
    rounds.data?.items,
    reports.data?.items,
  );
  return (
    <section className="db-card db-main">
      <div className="db-title">
        <h2>
          <Link to={`/projects/${project.projectId}/trading`}>
            {project.name}
          </Link>
        </h2>
        <Badge tone={stage.tone}>{stage.label}</Badge>
      </div>
      <div className="pg-metrics">
        <div>
          <span>유통 좌수</span>
          <b>{formatQuantity(overview?.outstandingQuantity)}</b>
        </div>
        <div>
          <span>권리자 수</span>
          <b>{overview ? `${overview.holderCount}명` : EMPTY}</b>
        </div>
        <div>
          <span>거래 건수</span>
          <b>{trading.data ? `${trading.data.tradeCount}건` : EMPTY}</b>
        </div>
      </div>
      <p className="db-desc">
        운영 단계: 실적 제출 → 이익 분배 → 분배금 지급 → 사업 종료
      </p>
    </section>
  );
}

export function PrepProjectCard({ project }: { project: ProjectSummary }) {
  const needsDetail = project.status === "APPROVED" && !project.offeringId;
  const detail = useQuery({
    queryKey: ["project", project.projectId],
    enabled: needsDetail,
    queryFn: () => fetchProject(project.projectId),
  });
  const contract = useContract(
    project.projectId,
    Boolean(detail.data?.issuanceApplicationId),
  );
  const stage = prepStage(project, detail.data, contract.data);
  return (
    <section className="db-card">
      <div className="db-title">
        <h2>
          <Link to={`/projects/${project.projectId}/overview`}>
            {project.name}
          </Link>
        </h2>
      </div>
      <Badge tone={stage.tone}>{stage.label}</Badge>
    </section>
  );
}
