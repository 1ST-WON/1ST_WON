import { Link } from "react-router-dom";
import { PILOT } from "@/features/demo/pilotData";

const ok = (text: string) => <b className="hs-ok">• {text}</b>;

const SECTIONS: { title: string; rows: [string, React.ReactNode][] }[] = [
  {
    title: "실적 기록",
    rows: [
      ["실제 매출", PILOT.revenue],
      ["실제 비용", PILOT.cost],
      ["확정 손익", PILOT.profit],
      ["사업 진행 현황", PILOT.progress],
    ],
  },
  {
    title: "증권사 검토",
    rows: [
      ["검토 결과", ok("확정")],
      ["제출 버전", "v1"],
      ["확정 일시", PILOT.confirmedAt],
      ["반려 이력", "없음"],
    ],
  },
];

export default function PilotReportPage() {
  return (
    <>
      <div className="gp-crumb">
        <Link to="/">성장</Link>
        <i>›</i>
        <span>{PILOT.name}</span>
        <i>›</i>
        <span>실적 제출 및 검토 결과</span>
      </div>
      <div className="hs-title">
        <h1>실적이 확정되었어요</h1>
        <span className="hs-state">• 사업 종료 · 읽기 전용</span>
      </div>
      <p className="hs-sub">
        {PILOT.name}의 실적 제출 및 검토 결과 기록입니다. 새로운 업무를 요청할
        수 없습니다.
      </p>
      <div className="hs-grid">
        {SECTIONS.map(({ title, rows }) => (
          <section key={title} className="hs-card">
            <h2>{title}</h2>
            <ul>
              {rows.map(([label, value]) => (
                <li key={label}>
                  <span>{label}</span>
                  <b>{value}</b>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section className="hs-band">
        <div>
          <h3>대표님의 다음 성장도 함께하겠습니다</h3>
          <p>쌓아온 금융 경험을 바탕으로 새로운 사업을 준비해 보세요.</p>
        </div>
        <Link className="gp-cta" to="/projects/new">
          새로운 사업 준비하기
        </Link>
      </section>
    </>
  );
}
