import { useSearchParams } from "react-router-dom";
import { GuideFocus } from "./GuideFocus";
import "./guide-focus.css";

const publication = [
  {
    selector: "dialog button",
    label: "청약 시작",
    heading: "공모 공개 확정",
    tip: "공개를 확정하면 투자자가 MTS에서 이 공모에 청약할 수 있어요.",
  },
  {
    selector: 'a[href*="guide=wo101"]',
    heading: "투자자 화면 열기",
    tip: "방금 공개한 왓온 공모를 열어 모집 조건과 투자설명서를 확인해요.",
  },
  {
    selector: "button",
    label: "청약 시작",
    heading: "공모 청약 시작",
    tip: "증권사가 심사를 마친 왓온의 사업과 모집 조건을 투자자에게 공개해요.",
  },
];
const payout = [
  {
    selector: 'dialog button[type="submit"]',
    label: "지급 실행",
    heading: "분배금 지급 확정",
    tip: "확정된 분배금을 지급하면 투자자의 모의 계좌 예수금에 반영돼요.",
  },
  {
    selector: 'a[href*="guide=wo404"]',
    heading: "분배 결과 확인",
    tip: "MTS에서 같은 회차의 지급액과 내 계좌에 들어온 예수금을 확인해요.",
  },
  {
    selector: "button",
    label: "지급 실행",
    heading: "사업 이익 분배",
    tip: "기준일에 푸른결 종목을 보유한 투자자에게 확정된 분배금을 지급해요.",
  },
];

export function BrokerDemoGuide({ step }: { step: "wo101" | "wo404" }) {
  const [params] = useSearchParams();
  if (params.get("guide") !== step) return null;
  return (
    <GuideFocus
      title={step === "wo101" ? "1/3 청약" : "3/3 분배"}
      targets={step === "wo101" ? publication : payout}
    />
  );
}

const reviewerRounds = {
  selector: "[data-operation-list] table",
  firstColumn: true,
  heading: "분배금을 지급할 회차 고르기",
  tip: "회차 열에서 상태가 확정인 항목을 눌러 보세요. 완료된 회차는 이미 지급 내역을 확인할 수 있어요.",
};

const reviewerPayment = [
  {
    selector: 'dialog button[type="submit"]',
    label: "지급 실행",
    heading: "분배금 지급 확정하기",
    tip: "지급 실행을 한 번 더 누르면 해당 회차의 분배금이 모의 계좌에 입금돼요.",
  },
  {
    selector: "[data-reviewer-mts-payout]",
    reveal: true,
    heading: "MTS에서 입금 확인하기",
    tip: "지급이 끝났어요. 버튼을 눌러 MTS 국내잔고에서 예수금과 이번 분배금을 확인해요.",
  },
  {
    selector: "#detail button",
    label: "지급 실행",
    reveal: true,
    heading: "확정된 분배금 지급하기",
    tip: "선택한 회차의 지급 대상과 금액을 확인하고 지급 실행을 눌러요.",
  },
  {
    selector: "#detail button",
    label: "지급 금액 확정",
    reveal: true,
    heading: "지급 금액 먼저 확정하기",
    tip: "이 회차는 아직 산정 완료 상태예요. 금액을 확정하거나 목록에서 다른 회차를 선택해 주세요.",
  },
  reviewerRounds,
];

export function ReviewerPayoutGuide({ selected }: { selected: boolean }) {
  return (
    <GuideFocus
      title="4단계 · 분배금 지급"
      targets={selected ? reviewerPayment : [reviewerRounds]}
    />
  );
}
