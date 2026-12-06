import { Fragment } from "react";
import { Link, matchPath, useLocation, useNavigate } from "react-router-dom";
import { isMockMode } from "@/shared/config/env";
import { DEMO_LIVE, DEMO_PAST } from "@/features/home/demoData";
import { groupProjects, useProjects } from "../hooks/useProjects";
import { ProjectSelect, type ProjectOptionGroup } from "./ProjectSelect";
import { SideIcon, type SideIconName } from "./SideIcons";

type MenuKey =
  | "overview"
  | "distribution"
  | "trading"
  | "custody"
  | "profit"
  | "payout"
  | "closure";
type MenuItem = { key: MenuKey; label: string; icon: SideIconName };

const MENU_GROUPS: { title: string; items: MenuItem[] }[] = [
  {
    title: "사업 관리",
    items: [
      { key: "overview", label: "사업 현황", icon: "trend" },
      { key: "distribution", label: "실적 제출 및 검토 결과", icon: "doc" },
    ],
  },
  {
    title: "증권 관리",
    items: [
      { key: "trading", label: "증권 및 시장 현황", icon: "chart" },
      { key: "custody", label: "증권 관리 결과", icon: "shield" },
    ],
  },
  {
    title: "분배 및 종료",
    items: [
      { key: "profit", label: "이익 분배", icon: "coin" },
      { key: "payout", label: "지급 결과", icon: "swap" },
      { key: "closure", label: "사업 종료", icon: "leaf" },
    ],
  },
];

type DemoKind = "live" | "pilot";
const DEMO_MENU_PATHS: Record<DemoKind, Partial<Record<MenuKey, string>>> = {
  live: {
    overview: "/live/home",
    distribution: "/live/report",
    trading: "/live/charge",
    custody: "/live/status",
    profit: "/live/profit",
    payout: "/live/payout",
    closure: "/live/closure",
  },
  pilot: {
    overview: "/history/pilot",
    custody: "/history/pilot/custody",
    distribution: "/history/pilot/report",
    profit: "/history/pilot/profit",
    payout: "/history/pilot/payout",
    closure: "/history/pilot",
  },
};
const DEMO_HOME: Record<DemoKind, string> = {
  live: "/live/home",
  pilot: "/history/pilot",
};
const DEMO_VALUE: Record<DemoKind, string> = {
  live: "ex:live",
  pilot: "ex:pilot",
};
const MENU_STORAGE_KEY = "issuer.menu";
const NO_PROJECT_HINT = "사업을 먼저 등록해 주세요";

function demoKindOf(pathname: string): DemoKind | null {
  if (pathname.startsWith("/live/")) return "live";
  if (pathname.startsWith("/history/pilot")) return "pilot";
  return null;
}

function projectRoute(pathname: string) {
  const detail = matchPath("/projects/:pid/:tab?", pathname)?.params;
  if (detail?.pid && detail.pid !== "new") {
    return { pid: detail.pid, tab: detail.tab ?? "overview" };
  }
  const prep = matchPath("/prep/:pid", pathname)?.params;
  if (prep?.pid) return { pid: prep.pid, tab: null };
  return { pid: null, tab: null };
}

export function PortalSidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { data: page } = useProjects();
  const projects = page?.items ?? [];
  const grouped = groupProjects(projects);
  const demo = isMockMode ? demoKindOf(pathname) : null;
  const route = projectRoute(pathname);
  const pid = route.pid ?? projects[0]?.projectId ?? null;
  const toOption = (p: { projectId: string; name: string }) => ({
    value: p.projectId,
    name: p.name,
  });

  const optionGroups: ProjectOptionGroup[] = [
    {
      title: "진행 중인 사업",
      tone: "live",
      options: [
        ...grouped.live.map(toOption),
        ...(isMockMode
          ? [{ value: DEMO_VALUE.live, name: DEMO_LIVE.name }]
          : []),
      ],
    },
    {
      title: "준비 중인 사업",
      tone: "prep",
      options: grouped.prep.map(toOption),
    },
    {
      title: "함께해 온 사업",
      tone: "done",
      options: [
        ...grouped.done.map(toOption),
        ...(isMockMode
          ? [{ value: DEMO_VALUE.pilot, name: DEMO_PAST.name }]
          : []),
      ],
    },
  ];
  const current = demo ? DEMO_VALUE[demo] : (pid ?? "");

  const select = (value: string) => {
    if (value === DEMO_VALUE.live) navigate(DEMO_HOME.live);
    else if (value === DEMO_VALUE.pilot) navigate(DEMO_HOME.pilot);
    else navigate(`/projects/${value}/overview`);
  };

  // 같은 화면을 가리키는 메뉴가 여러 개여도 마지막으로 누른 하나만 선택 표시한다
  const stored = sessionStorage.getItem(MENU_STORAGE_KEY);
  const demoLabelsHere = demo
    ? MENU_GROUPS.flatMap((g) => g.items).filter(
        (item) => DEMO_MENU_PATHS[demo][item.key] === pathname,
      )
    : [];
  const chosenLabel = demoLabelsHere.some((item) => item.label === stored)
    ? stored
    : demoLabelsHere[0]?.label;

  const renderItem = (item: MenuItem) => {
    const icon = (
      <i>
        <SideIcon name={item.icon} />
      </i>
    );
    const remember = () => sessionStorage.setItem(MENU_STORAGE_KEY, item.label);
    if (demo) {
      const target = DEMO_MENU_PATHS[demo][item.key];
      const active =
        target === pathname &&
        item.label === chosenLabel &&
        target !== undefined;
      return (
        <Link
          key={item.key}
          to={target ?? DEMO_HOME[demo]}
          className={`ap-item ${active ? "on" : ""}`}
          onClick={remember}
        >
          {icon}
          <span>{item.label}</span>
        </Link>
      );
    }
    if (!pid) {
      return (
        <span key={item.key} className="ap-item off" title={NO_PROJECT_HINT}>
          {icon}
          <span>{item.label}</span>
        </span>
      );
    }
    return (
      <Link
        key={item.key}
        to={`/projects/${pid}/${item.key}`}
        className={`ap-item ${route.tab === item.key ? "on" : ""}`}
        onClick={remember}
      >
        {icon}
        <span>{item.label}</span>
      </Link>
    );
  };

  return (
    <aside className="ap-side" aria-label="사업 메뉴">
      <Link className="ap-back" to="/">
        ‹&nbsp;&nbsp;우리 기업의 성장
      </Link>
      <ProjectSelect
        groups={optionGroups}
        current={current}
        onSelect={select}
      />
      <Link
        className={`ap-item ${pathname === "/" || pathname.startsWith("/prep/") ? "on" : ""}`}
        to="/"
      >
        <i>
          <SideIcon name="home" />
        </i>
        <span>프로젝트 홈</span>
      </Link>
      {MENU_GROUPS.map((group) => (
        <Fragment key={group.title}>
          <p className="ap-group">{group.title}</p>
          {group.items.map(renderItem)}
        </Fragment>
      ))}
      <div className="ap-partner">
        <b>함께하는 금융 파트너</b>
        <span>
          금융 업무가
          <br />
          궁금하신가요?
        </span>
        <Link className="ap-partner-btn" to="/support">
          전담 지원 안내
        </Link>
      </div>
      <div className="ap-brand">
        <b>우리투자증권</b>
        <span>우리의 내일을 함께 만드는 금융</span>
      </div>
    </aside>
  );
}
