import { Link } from "react-router-dom";
import {
  SideIcon,
  type SideIconName,
} from "@/features/portal/components/SideIcons";
import { buildDemoTrades, DEMO_LIVE } from "../demoData";

const MIN_BAR_PERCENT = 1.5;
const TENTH = BigInt(10);
const ZERO = BigInt(0);

const QUICK_LINKS: { icon: SideIconName; label: string; to: string }[] = [
  { icon: "trend", label: "사업 현황 확인", to: "/live/home" },
  { icon: "doc", label: "증권 관리 결과", to: "/live/status" },
  { icon: "coin", label: "이익 분배 준비", to: "/live/profit" },
];

function Arrow() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M6 3l5 5-5 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// 발행 좌수 대비 이번 달 체결 비율을 소수 첫째 자리까지 반올림해 문자열로 만든다.
function monthlyPercent(quantity: bigint) {
  const tenths =
    (quantity * BigInt(2000) + DEMO_LIVE.units) / (DEMO_LIVE.units * BigInt(2));
  const fraction = tenths % TENTH;
  return {
    text:
      fraction === ZERO
        ? String(tenths / TENTH)
        : `${tenths / TENTH}.${fraction}`,
    // 막대 너비는 화면 좌표라 Number를 쓴다
    width: Math.max(Number(tenths) / 10, MIN_BAR_PERCENT),
  };
}

export function MonthlyProgressCard() {
  const end = new Date(DEMO_LIVE.endAt);
  const monthStart = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1);
  const quantity = buildDemoTrades()
    .filter((q) => q.t >= monthStart)
    .reduce((sum, q) => sum + q.volume, ZERO);
  const percent = monthlyPercent(quantity);

  return (
    <section className="db-card">
      <h2 className="db-h">이번 달 진행 상황</h2>
      <div className="db-prog">
        <span>이번 달 체결 수량</span>
        <b>
          {quantity.toLocaleString("ko-KR")}
          <small>좌</small>
        </b>
        <em>발행 좌수 대비 {percent.text}%</em>
        <div className="db-bar">
          <i style={{ width: `${percent.width}%` }}></i>
        </div>
      </div>
      {QUICK_LINKS.map((link) => (
        <Link key={link.to} className="db-quick" to={link.to}>
          <i>
            <SideIcon name={link.icon} />
          </i>
          <span>{link.label}</span>
          <Arrow />
        </Link>
      ))}
    </section>
  );
}
