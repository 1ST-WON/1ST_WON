import { CompletionView } from "@/features/demo/components/CompletionView";
import { PILOT } from "@/features/demo/pilotData";

export default function PilotHistoryPage() {
  return (
    <CompletionView
      badge="모든 금융 업무 완료"
      title={
        <>
          대표님, 또 하나의 여정을
          <br />
          마치셨네요!
        </>
      }
      sub={
        <>
          사업의 시작부터 마지막 금융 업무까지,
          <br />
          우리투자증권과 함께해 주셔서 감사합니다.
        </>
      }
      caption={`${PILOT.name} · 종료 기록`}
      image="img/history-wibee.jpg"
      stats={[
        ["확정 조달금액", PILOT.raised],
        ["사업 운영 기간", PILOT.months],
        ["최종 확정 손익", PILOT.profitShort],
        ["최종 이익 분배금", PILOT.investorShort],
      ]}
      flowTitle="시작의 약속부터, 마지막 확인까지"
      flowTag="정상 종료"
      steps={[
        {
          name: "실적 확정",
          state: "done",
          date: PILOT.confirmedDate,
          note: "증권사 검토 완료",
        },
        {
          name: "분배 지급",
          state: "done",
          date: PILOT.paidDate,
          note: `${PILOT.investorFull} 처리`,
        },
        {
          name: "권리 소멸",
          state: "done",
          date: PILOT.endedDate,
          note: "소멸 처리 완료",
        },
        {
          name: "최종 대사",
          state: "done",
          date: PILOT.endedDate,
          note: "최종 확인 정상",
        },
      ]}
      note={`종료 확인: ${PILOT.endedAt} KST · 권리 소멸 및 최종 대사를 포함한 금융 업무 완료 기준`}
      footer={[
        { label: "성장 이력 보기", to: "/history/pilot/record" },
        { label: "새로운 사업 준비하기", to: "/projects/new", primary: true },
      ]}
    />
  );
}
