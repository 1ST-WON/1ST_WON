import { Fragment } from "react";
import { Link } from "react-router-dom";
import { PageTop } from "@/features/demo/components/PageTop";
import { LIVE_INFO } from "@/features/demo/pilotData";
import { DEMO_LIVE } from "@/features/home/demoData";
import { group } from "@/features/home/priceFormat";

export default function LiveInfoPage() {
  const rows: [string, string][] = [
    ["사업 내용", DEMO_LIVE.description],
    ["증권명", DEMO_LIVE.name],
    ["확정 조달금액", LIVE_INFO.targetAmountText],
    ["총 발행 좌수", `${group(DEMO_LIVE.units)}좌`],
    ["최초 발행가격", `${group(DEMO_LIVE.issuePrice)}원`],
    ["사업 기간", `${LIVE_INFO.periodText} (${LIVE_INFO.months})`],
    ["투자자 이익 배분율", LIVE_INFO.sharePercent],
    ["데이터 기준 시점", LIVE_INFO.asOfFull],
  ];
  return (
    <>
      <PageTop name={DEMO_LIVE.name} />
      <div className="pf-title">
        <h1>{DEMO_LIVE.name} 사업 정보</h1>
        <em className="pf-chip blue">• 사업 운영 중</em>
      </div>
      <p className="pf-sub">발행된 증권과 사업의 확정 정보입니다.</p>
      <section className="pf-card">
        <dl className="pf-lines">
          {rows.map(([label, value]) => (
            <Fragment key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </Fragment>
          ))}
        </dl>
        <Link className="pf-btn ghost" to="/live/home">
          사업 홈으로 돌아가기
        </Link>
      </section>
    </>
  );
}
