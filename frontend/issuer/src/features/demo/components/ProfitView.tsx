import { Link } from "react-router-dom";
import { PageTop } from "./PageTop";
import { Steps, type StepItem } from "./Steps";

type ProfitViewProps = {
  name: string;
  title: string;
  chip: string;
  tone: string;
  stateText: string;
  sub: string;
  profitLabel: string;
  profit: string;
  percent: string;
  investor: string;
  company: string;
  steps: StepItem[];
  button: { label: string; to: string };
  fine: string;
};

const RING_RADIUS = 70;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const PERCENT_MAX = 100;

// 도넛 길이는 화면 좌표라 Number를 쓴다. 분배 비율 자체는 문자열로만 다룬다.
function Ring({ percent }: { percent: string }) {
  const clamped = Math.max(0, Math.min(PERCENT_MAX, Number(percent)));
  const arc = (clamped / PERCENT_MAX) * RING_CIRCUMFERENCE;
  return (
    <svg className="pf-ring" viewBox="0 0 180 180" aria-hidden="true">
      <circle
        cx="90"
        cy="90"
        r={RING_RADIUS}
        fill="none"
        stroke="#a9c8e4"
        strokeWidth="22"
      />
      <circle
        cx="90"
        cy="90"
        r={RING_RADIUS}
        fill="none"
        stroke="#0067ac"
        strokeWidth="22"
        strokeDasharray={`${arc.toFixed(1)} ${(RING_CIRCUMFERENCE - arc).toFixed(1)}`}
        transform="rotate(-90 90 90)"
      />
    </svg>
  );
}

export function ProfitView(props: ProfitViewProps) {
  return (
    <>
      <PageTop name={props.name} />
      <div className="pf-title">
        <h1>{props.title}</h1>
        <em className={`pf-chip ${props.tone}`}>• {props.chip}</em>
      </div>
      <p className="pf-sub">{props.sub}</p>
      <div className="pf-grid">
        <section className="pf-card">
          <span className="pf-k">{props.profitLabel}</span>
          <div className="pf-big">{props.profit}</div>
          <p className="pf-note1">계약상 투자자 이익배분율 {props.percent}%</p>
          <div className="pf-donut">
            <Ring percent={props.percent} />
            <div className="pf-donut-c">
              <small>투자자 배분 비율</small>
              <b>{props.percent}%</b>
            </div>
            <ul className="pf-legend">
              <li>
                <span>
                  <i className="a"></i>투자자 전체 이익 분배금
                </span>
                <b>{props.investor}</b>
              </li>
              <li>
                <span>
                  <i className="b"></i>기업 귀속 이익
                </span>
                <b>{props.company}</b>
              </li>
            </ul>
          </div>
          <div className="pf-formula">
            <span>{props.profitLabel.replace("사업 ", "")}</span>
            <b>{props.profit}</b>
            <i>×</i>
            <span>이익배분율</span>
            <b>{props.percent}%</b>
          </div>
          <div className="pf-info">
            분배금은 사업 이익의 배분이며, 투자 원금의 반환을 의미하지 않습니다.
            개별 투자자 분배금은 우리투자증권이 관리합니다.
          </div>
        </section>
        <section className="pf-card">
          <h2>우리투자증권이 함께하는 분배</h2>
          <Steps steps={props.steps} />
          <dl className="pf-rows">
            <dt>분배 재원</dt>
            <dd>{props.investor}</dd>
            <dt>분배 횟수</dt>
            <dd>사업당 1회</dd>
            <dt>현재 상태</dt>
            <dd className={props.tone}>• {props.stateText}</dd>
          </dl>
          <Link className="pf-btn" to={props.button.to}>
            {props.button.label}
          </Link>
          <p className="pf-fine">{props.fine}</p>
        </section>
      </div>
    </>
  );
}
