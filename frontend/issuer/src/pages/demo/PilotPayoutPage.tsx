import { PayoutView } from "@/features/demo/components/PayoutView";
import { PILOT } from "@/features/demo/pilotData";

export default function PilotPayoutPage() {
  return (
    <PayoutView
      name={PILOT.name}
      title="약속한 분배, 처리 결과를 확인해요"
      chip="지급 완료"
      tone="ok"
      bigLabel="실제 지급액"
      big={PILOT.investorShort}
      rows={[
        ["지급 요청 상태", "접수 완료"],
        ["분배 예정액", PILOT.investorShort],
        ["실제 지급액", PILOT.investorFull],
        ["지급 처리일시", PILOT.paidAt],
        ["지급 처리 결과", "정상 처리", "ok"],
      ]}
      steps={[
        {
          title: "분배 지급 결과 확인",
          sub: "실제 처리 결과와 일시를 확인했어요",
          done: true,
        },
        {
          title: "권리 소멸 및 최종 대사",
          sub: "권리 소멸과 최종 대사가 완료됐어요",
          done: true,
        },
        {
          title: "사업 종료 확인",
          sub: "필수 금융 업무가 모두 완료됐어요",
          done: true,
        },
      ]}
      button={{ label: "사업 종료 현황", to: "/history/pilot" }}
    />
  );
}
