import { Link, Navigate, useParams } from "react-router-dom";
import { isMockMode } from "@/shared/config/env";
import { useCompany } from "@/features/company/hooks/useCompany";
import { useProject } from "@/features/projects/api";
import { Badge, Card, Empty, Loaded } from "@/features/projects/components/ui";
import { isNotFound } from "@/shared/api/errors";
import { PROJECT_STATUS } from "@/features/projects/labels";
import ContractTab from "@/features/projects/tabs/Contract";
import {
  DistributionTab,
  PayoutTab,
  ProfitTab,
} from "@/features/projects/tabs/Distribution";
import IssuanceTab from "@/features/projects/tabs/Issuance";
import OfferingTab from "@/features/projects/tabs/Offering";
import OverviewTab from "@/features/projects/tabs/Overview";
import ReviewTab from "@/features/projects/tabs/Review";
import {
  ClosureTab,
  CustodyTab,
  TradingTab,
} from "@/features/projects/tabs/Securities";
import type { TabProps } from "@/features/projects/tabs/types";
import { lazy, Suspense, type ComponentType } from "react";

const SimPanel = lazy(() =>
  import("@/features/projects/components/SimPanel").then((m) => ({
    default: m.SimPanel,
  })),
);

const HEAD_TABS = [
  ["overview", "개요·서류"],
  ["review", "심사"],
  ["contract", "발행 신청·계약"],
  ["offering", "공모·청약"],
  ["issuance", "발행·조달금"],
] as const;

const TABS: Record<string, ComponentType<TabProps>> = {
  overview: OverviewTab,
  review: ReviewTab,
  contract: ContractTab,
  offering: OfferingTab,
  issuance: IssuanceTab,
  trading: TradingTab,
  custody: CustodyTab,
  distribution: DistributionTab,
  profit: ProfitTab,
  payout: PayoutTab,
  closure: ClosureTab,
};

export default function ProjectDetailPage() {
  const { pid = "", tab = "overview" } = useParams();
  const company = useCompany();
  const project = useProject(pid);
  const Tab = TABS[tab];
  if (!Tab) return <Navigate to={`/projects/${pid}/overview`} replace />;
  if (isNotFound(project.error))
    return (
      <Card>
        <Empty title="사업을 찾을 수 없어요">
          <Link to="/projects">사업 목록으로 돌아가기</Link>
        </Empty>
      </Card>
    );

  return (
    <>
      <Loaded query={project}>
        {(data) => {
          if (data.companyId !== company?.companyId)
            return <Navigate to="/projects" replace />;
          const status = PROJECT_STATUS[data.status];
          const showHead = HEAD_TABS.some(([key]) => key === tab);
          return (
            <>
              <div className="pg-title">
                <div>
                  <div className="pg-crumb">
                    <Link to="/projects">사업 관리</Link> › {data.name}
                  </div>
                  <h1>{data.name}</h1>
                </div>
                <Badge tone={status.tone}>{status.label}</Badge>
              </div>
              {showHead && (
                <nav className="pg-tabs" aria-label="사업 상세 탭">
                  {HEAD_TABS.map(([key, label]) => (
                    <Link
                      key={key}
                      to={`/projects/${pid}/${key}`}
                      className={tab === key ? "on" : ""}
                    >
                      {label}
                    </Link>
                  ))}
                </nav>
              )}
              <Tab key={pid} projectId={pid} project={data} />
            </>
          );
        }}
      </Loaded>
      {isMockMode && (
        <Suspense fallback={null}>
          <SimPanel />
        </Suspense>
      )}
    </>
  );
}
