import { Link } from "react-router-dom";
import { PILOT } from "@/features/demo/pilotData";

type Row = [label: string, value: React.ReactNode];

function Card({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <section className="hs-card">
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
  );
}

const ok = (text: string) => <b className="hs-ok">• {text}</b>;

export default function PilotRecordPage() {
  return (
    <>
      <div className="gp-crumb">
        <Link to="/">성장</Link>
        <i>›</i>
        <span>{PILOT.name}</span>
      </div>
      <div className="hs-title">
        <h1>{PILOT.name}의 성장 기록</h1>
        <span className="hs-state">• 사업 종료 · 읽기 전용</span>
      </div>
      <p className="hs-sub">
        완료된 사업의 읽기 전용 기록입니다. 새로운 업무를 요청할 수 없습니다.
      </p>
      <div className="hs-grid">
        <Card
          title="최종 사업 성과"
          rows={[
            ["확정 매출", PILOT.revenue],
            ["확정 비용", PILOT.cost],
            ["확정 손익", PILOT.profit],
            ["투자자 전체 이익 분배금", PILOT.investorFull],
            ["기업 귀속 이익", PILOT.companyFull],
            ["지급 처리일시", PILOT.paidAt],
          ]}
        />
        <section className="hs-card">
          <h2>금융 업무 완료 기록</h2>
          <ul>
            {(
              [
                ["증권 계좌부 관리", ok("완료")],
                ["최종 분배 지급", ok("정상 처리")],
                ["증권 권리 소멸", ok("완료")],
                ["최종 대사 결과", ok("정상")],
                ["사업 종료일시", PILOT.endedAt],
              ] as Row[]
            ).map(([label, value]) => (
              <li key={label}>
                <span>{label}</span>
                <b>{value}</b>
              </li>
            ))}
          </ul>
          <Link className="hs-link" to="/history/pilot">
            종료 기록 보기 &nbsp;›
          </Link>
        </section>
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
