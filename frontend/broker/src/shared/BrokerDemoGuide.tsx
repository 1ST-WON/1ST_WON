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
