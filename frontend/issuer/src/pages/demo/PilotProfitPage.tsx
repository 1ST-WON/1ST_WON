import { ProfitView } from "@/features/demo/components/ProfitView";
import { PILOT } from "@/features/demo/pilotData";

export default function PilotProfitPage() {
  return (
    <ProfitView
      name={PILOT.name}
      title="함께 만든 성과, 약속한 만큼 나눠요"
      chip="분배금 산정 완료"
      tone="ok"
      stateText="지급 완료"
      sub="투자계약에 따른 전체 이익 분배 결과입니다."
      profitLabel="확정 사업 손익"
      profit={PILOT.profitShort}
      percent={PILOT.sharePercent}
      investor={PILOT.investorShort}
      company={PILOT.companyShort}
      steps={[
        {
          title: "사업 실적 확정",
          sub: "증빙 검토에 따른 확정 손익 확인",
          done: true,
        },
        {
          title: "기준일 권리자 확정",
          sub: "증권사 확인 결과에 따른 권리 확인",
          done: true,
        },
        {
          title: "계약에 따른 분배금 산정",
          sub: `전체 분배금 ${PILOT.investorShort}`,
          done: true,
        },
        { title: "지급 처리", sub: "지급 처리 완료", done: true },
      ]}
      button={{ label: "지급 결과 확인", to: "/history/pilot/payout" }}
      fine="개별 권리자 정보는 제공되지 않아요. 기업 귀속 이익은 송금액이 아니에요."
    />
  );
}
