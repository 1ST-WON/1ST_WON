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
import {
  groupProjects,
  useProjects,
} from "@/features/portal/hooks/useProjects";
import { isMockMode } from "@/shared/config/env";

const DEMO_LIVE_COUNT = isMockMode ? 1 : 0;
const DEMO_DONE_COUNT = isMockMode ? 1 : 0;

export default function Home() {
  const companyName = useCompany()?.name ?? "";
  const { data: projects = [], error } = useProjects();
  const { live, prep, done } = groupProjects(projects);

  // 확정 조달금액은 명세의 프로젝트 응답에 없어 실제 사업은 '-'로 보여 준다
  const rows: ProjectRow[] = [
    ...live.map((p) => ({
      key: p.projectId,
      name: p.name,
      chip: "운영 중",
      tone: "live" as const,
      amount: null,
      to: `/projects/${p.projectId}`,
    })),
    ...(isMockMode
      ? [
          {
            key: "demo-live",
            name: DEMO_LIVE.name,
            chip: "운영 중",
            tone: "live" as const,
            amount: DEMO_LIVE.targetAmount,
            to: "/live/home",
          },
        ]
      : []),
    ...prep.map((p) => ({
      key: p.projectId,
      name: p.name,
      chip: "준비 중",
      tone: "prep" as const,
      amount: null,
      to: `/prep/${p.projectId}`,
    })),
    ...done.map((p) => ({
      key: p.projectId,
      name: p.name,
      chip: "정상 종료",
      tone: "done" as const,
      amount: null,
      to: `/projects/${p.projectId}/closure`,
    })),
    ...(isMockMode
      ? [
          {
            key: "demo-done",
            name: DEMO_PAST.name,
            chip: "정상 종료",
            tone: "done" as const,
            amount: DEMO_PAST.targetAmount,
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
        {isMockMode ? (
          <RunningBusinessCard />
        ) : (
          <section className="db-card db-main">
            <p className="db-desc">진행 중인 사업이 없습니다.</p>
          </section>
        )}
        {isMockMode && <MonthlyProgressCard />}
        <NoticeCard />
      </div>
      <MyProjectsTable rows={rows} />
    </>
  );
}
