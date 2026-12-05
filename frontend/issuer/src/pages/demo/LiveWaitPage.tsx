import { PageTop } from "@/features/demo/components/PageTop";
import { WaitCard } from "@/features/demo/components/WaitCard";
import { DEMO_LIVE } from "@/features/home/demoData";

type WaitKind = "report" | "profit" | "payout" | "closure";

const CONTENT: Record<
  WaitKind,
  {
    title: string;
    sub: string;
    card: string;
    description: React.ReactNode;
    buttonLabel: string;
    to: string;
  }
> = {
  report: {
    title: "사업의 실적을 들려줄 시간을 준비해요",
    sub: "사업 운영이 마무리되면 매출과 비용을 제출하고 증권사 검토 결과를 확인할 수 있어요.",
    card: "실적 제출 시점을 기다리고 있어요",
    description: (
      <>
        현재는 사업 운영 중이에요. 증권사가 분배 회차를 등록하면
        <br />
        제출할 수 있어요. 준비가 되면 이곳에서 안내해 드려요.
      </>
    ),
    buttonLabel: "현재 사업 현황 확인",
    to: "/live/home",
  },
  profit: {
    title: "성과를 나누는 다음 단계",
    sub: "실적이 확정되면 계약에 따른 분배금 산정 결과가 제공됩니다.",
    card: "사업 실적 확정을 기다리고 있어요",
    description: (
      <>
        확정 전 매출과 손익으로 분배금을 산정하지 않습니다. 우리투자증권이 실적
        <br />
        검토와 계약 확인을 마친 뒤 안내합니다.
      </>
    ),
    buttonLabel: "현재 사업 현황 확인",
    to: "/live/home",
  },
  payout: {
    title: "분배금 지급은 다음 순서예요",
    sub: "분배금이 확정되면 지급 요청과 처리 결과를 확인할 수 있어요.",
    card: "분배금 확정을 기다리고 있어요",
    description: (
      <>
        이익 분배가 확정되면 지급을 요청할 수 있어요.
        <br />
        지급 요청 이후의 처리 결과는 이곳에서 확인해요.
      </>
    ),
    buttonLabel: "이익 분배 단계 확인",
    to: "/live/profit",
  },
  closure: {
    title: "사업 종료는 마지막 단계예요",
    sub: "분배와 최종 정산이 끝나면 증권사가 권리 소멸과 최종 대사를 진행해요.",
    card: "종료 절차를 기다리고 있어요",
    description: (
      <>
        사업이 운영 중이라 종료 절차가 시작되지 않았어요.
        <br />
        필수 금융 업무가 끝난 뒤 종료 결과를 안내해 드려요.
      </>
    ),
    buttonLabel: "현재 사업 현황 확인",
    to: "/live/home",
  },
};

export default function LiveWaitPage({ kind }: { kind: WaitKind }) {
  return (
    <>
      <PageTop name={DEMO_LIVE.name} />
      <WaitCard {...CONTENT[kind]} />
    </>
  );
}
