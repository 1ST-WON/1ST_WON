import { HomeBanner } from "@/features/home/components/HomeBanner";
import {
  MyProjectsTable,
  type ProjectRow,
} from "@/features/home/components/MyProjectsTable";
import { MonthlyProgressCard } from "@/features/home/components/MonthlyProgressCard";
import { NoticeCard } from "@/features/home/components/NoticeCard";
import { RunningBusinessCard } from "@/features/home/components/RunningBusinessCard";
import { DEMO_LIVE, DEMO_PAST } from "@/features/home/demoData";
import { useCompany } from "@/features/company/hooks/useCompany";
import { useProjectBoard } from "@/features/portal/hooks/useProjects";
import {
  LiveProjectCard,
  PrepProjectCard,
} from "@/features/home/components/ProjectStageCards";
import { isMockMode } from "@/shared/config/env";

const DEMO_LIVE_COUNT = isMockMode ? 1 : 0;
const DEMO_DONE_COUNT = isMockMode ? 1 : 0;

export default function Home() {
  const companyName = useCompany()?.name ?? "";
  const { query, groups, overviewOf } = useProjectBoard();
  const { data: page, error } = query;
  const { live, prep, done } = groups;

  const rows: ProjectRow[] = [
    ...live.map((p) => ({
      key: p.projectId,
      name: p.name,
      chip: "운영 중",
      tone: "live" as const,
      to: `/projects/${p.projectId}`,
    })),
    ...(isMockMode
      ? [
          {
            key: "demo-live",
            name: DEMO_LIVE.name,
            chip: "운영 중",
            tone: "live" as const,
            to: "/live/home",
          },
        ]
      : []),
    ...prep.map((p) => ({
      key: p.projectId,
      name: p.name,
      chip: "준비 중",
      tone: "prep" as const,
      to: `/prep/${p.projectId}`,
    })),
    ...done.map((p) => ({
      key: p.projectId,
      name: p.name,
      chip: "정상 종료",
      tone: "done" as const,
      to: `/projects/${p.projectId}/closure`,
    })),
    ...(isMockMode
      ? [
          {
            key: "demo-done",
            name: DEMO_PAST.name,
            chip: "정상 종료",
            tone: "done" as const,
            to: "/history/pilot",
          },
        ]
      : []),
  ];
  const liveCount = live.length + DEMO_LIVE_COUNT;

  return (
    <>
      <HomeBanner
        companyName={companyName}
        liveCount={liveCount}
        prepCount={prep.length}
        doneCount={done.length + DEMO_DONE_COUNT}
      />
      {error && (
        <div className="callout red" role="alert">
          {error.message}
        </div>
      )}
      <div className="gp-sec">
        <h2>진행 중인 사업</h2>
        <i className="gp-cnt">| {liveCount}건</i>
      </div>
      <div className="db-row">
        {isMockMode && <RunningBusinessCard />}
        {live.map((p) => (
          <LiveProjectCard
            key={p.projectId}
            project={p}
            overview={overviewOf(p.securityId)}
          />
        ))}
        {!live.length && !isMockMode && (
          <section className="db-card db-main">
            <p className="db-desc">
              {page
                ? "진행 중인 사업이 없습니다."
                : error
                  ? "사업을 불러오지 못했어요."
                  : "사업을 불러오고 있어요."}
            </p>
          </section>
        )}
        {isMockMode && <MonthlyProgressCard />}
        <NoticeCard />
      </div>
      {prep.length > 0 && (
        <>
          <div className="gp-sec">
            <h2>준비 중인 사업</h2>
            <i className="gp-cnt">| {prep.length}건</i>
          </div>
          <div className="db-row">
            {prep.map((p) => (
              <PrepProjectCard key={p.projectId} project={p} />
            ))}
          </div>
        </>
      )}
      <MyProjectsTable
        totalCount={(page?.totalCount ?? 0) + DEMO_LIVE_COUNT + DEMO_DONE_COUNT}
        rows={rows}
      />
    </>
  );
}
