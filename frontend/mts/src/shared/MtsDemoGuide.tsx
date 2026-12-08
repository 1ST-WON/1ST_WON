import { Link, useLocation, useSearchParams } from "react-router-dom";
import { GuideFocus } from "./GuideFocus";
import { presentationTours } from "@/shared/api/presentationOfferings";
import "./guide-focus.css";

const wo202 = "ad020000-0000-4000-8000-000000000202";

const subscription = [
  {
    selector: 'button[aria-label="닫기"]',
    heading: "설명서 읽기 마치기",
    tip: "설명서를 읽고 닫으면 청약 전에 확인할 투자 위험으로 돌아가요.",
  },
  {
    selector: "button",
    label: "인증하기",
    heading: "청약 접수",
    tip: "계좌 인증을 마치면 청약이 접수되고 필요한 증거금이 예약돼요.",
  },
  {
    selector: 'input[type="password"]',
    heading: "모의 계좌 인증",
    tip: "계좌 비밀번호 4자리로 본인 계좌를 확인해요.",
  },
  {
    selector: "button",
    label: "청약하기",
    heading: "청약 수량과 증거금 확인",
    tip: "신청할 수량과 예수금에서 예약할 증거금을 확인한 뒤 진행해요.",
  },
  {
    selector: "button",
    label: "+5토큰",
    heading: "청약 수량 선택",
    tip: "신청 수량에 따라 청약에 필요한 증거금이 달라져요.",
  },
  {
    selector: ".quantity-input input",
    heading: "청약 수량 입력",
    tip: "모집 조건에 맞는 수량을 입력하면 필요한 증거금을 확인할 수 있어요.",
  },
  {
    selector: "button",
    label: "확인하고 청약 수량 입력",
    heading: "청약 조건 확인 완료",
    tip: "설명서와 위험 확인을 마치면 투자하고 싶은 수량을 정할 수 있어요.",
  },
  {
    selector: ".biz-doc:not(:has(.done))",
    heading: "투자설명서 열기",
    tip: "사업의 자금 사용 계획과 수익 배분 조건, 주요 위험을 확인해요.",
  },
  {
    selector: 'input[type="checkbox"]:not(:checked)',
    heading: "투자 위험 확인",
    tip: "사업 성과에 따라 원금 손실이 생길 수 있어요. 각 위험을 읽고 체크해요.",
  },
  {
    selector: "button",
    label: "설명서·위험 확인",
    heading: "왓온 사업에 청약하기",
    scrollHint: "스크롤해서 사업 내용 보기",
    tip: "청약 전에 투자설명서에서 어떤 사업에 투자하고 수익을 어떻게 나누는지 확인해요.",
  },
  {
    selector: "button",
    label: "로그인하기",
    heading: "투자자 본인 확인",
    tip: "시연 투자자 계정으로 로그인하면 내 계좌로 진행할 수 있어요.",
  },
];

function trading(sell: boolean) {
  return [
    {
      selector: ".ticket-submit",
      label: "주문 내역 보기",
      heading: "주문 접수 결과",
      tip: "주문 상세에서 미체결 수량과 예약된 금액 또는 수량을 확인해요.",
    },
    {
      selector: "button",
      label: "인증하기",
      heading: "매매 주문 접수",
      tip: "계좌 인증을 완료하면 주문이 접수되고 필요한 예수금이나 수량이 예약돼요.",
    },
    {
      selector: 'input[type="password"]',
      heading: "모의 계좌 인증",
      tip: "계좌 비밀번호 4자리로 본인 계좌를 확인해요.",
    },
    {
      selector: ".ticket-submit",
      label: sell ? "판매하기" : "구매하기",
      heading: "지정가 주문 확인",
      tip: "입력한 지정가와 수량으로 주문이 가능한지 확인해요.",
    },
    {
      selector: ".quantity-shortcuts button",
      label: "+1토큰",
      heading: "주문 수량 선택",
      tip: "시연용으로 1좌를 선택하고 1좌당 지정가를 확인해요.",
    },
    {
      selector: ".issue-order button",
      label: sell ? "매도" : "매수",
      heading: sell ? "보유 종목 매도" : "거래 종목 매수",
      tip: sell
        ? "매도 주문이 접수되면 해당 수량이 예약되고 매도 가능 수량이 줄어요."
        : "매수 주문이 접수되면 주문금액과 예상 수수료가 예수금에서 예약돼요.",
    },
    {
      selector: "button",
      label: "로그인하기",
      heading: "투자자 본인 확인",
      tip: "시연 투자자 계정으로 로그인하면 내 계좌로 진행할 수 있어요.",
    },
  ];
}
const buy = trading(false);
const sell = trading(true);
const distribution = [
  {
    selector: "button",
    label: "로그인하기",
    heading: "내 분배 내역 조회",
    tip: "로그인하면 기준일 보유 수량에 따라 내 계좌에 배정된 분배금을 볼 수 있어요.",
  },
  {
    selector: ".demo-guide-next a",
    label: "국내잔고에서 예수금 확인",
    heading: "분배금 입금 확인",
    tip: "국내잔고에서 분배금만큼 모의 계좌 예수금이 늘었는지 확인해요.",
  },
];

export function MtsDemoGuide() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const step = params.get("guide");
  if (step === "wo101" && pathname.startsWith("/subscriptions/"))
    return (
      <GuideFocus key={pathname} title="1/3 청약" targets={subscription} />
    );
  if (
    (step === "wo202-buy" || step === "wo202-sell") &&
    (pathname === `/products/${wo202}` ||
      presentationTours.some(
        ({ tradeSecurityId }) => pathname === `/products/${tradeSecurityId}`,
      ))
  )
    return (
      <GuideFocus
        key={step}
        title="2/3 매수·매도"
        targets={step === "wo202-buy" ? buy : sell}
      />
    );
  if (step === "wo404" && pathname === "/payouts")
    return <GuideFocus key={step} title="3/3 분배" targets={distribution} />;
  return null;
}

export function GuideFinish() {
  const [params] = useSearchParams();
  if (params.get("guide") !== "wo404") return null;
  return (
    <div className="demo-guide-next">
      <Link to="/assets">국내잔고에서 예수금 확인</Link>
    </div>
  );
}

export function GuideNext({
  after,
}: {
  after: "subscription" | "buy" | "sell";
}) {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const step = params.get("guide");
  const tour = presentationTours.find(({ offeringId, tradeSecurityId }) =>
    after === "subscription"
      ? pathname === `/subscriptions/${offeringId}`
      : params.get("securityId") === tradeSecurityId,
  );
  const tradeId = tour?.tradeSecurityId ?? wo202;
  if (after === "subscription" && step === "wo101") {
    return (
      <div className="demo-guide-next">
        <p>다음은 이미 발행되어 거래 중인 해온열에너지 종목이에요.</p>
        <Link to={`/products/${tradeId}?guide=wo202-buy`}>
          다음 · 해온열에너지 매수·매도
        </Link>
      </div>
    );
  }
  if (after === "buy" && step === "wo202-buy") {
    return (
      <div className="demo-guide-next">
        <p>매수 주문의 예약 금액을 확인하고, 같은 종목을 매도해 보세요.</p>
        <Link to={`/products/${tradeId}?guide=wo202-sell`}>
          다음 · 매도 주문
        </Link>
      </div>
    );
  }
  if (after === "sell" && step === "wo202-sell") {
    const path =
      (import.meta.env.DEV
        ? "/distribution-payouts?"
        : "/broker/distribution-payouts?") +
      new URLSearchParams({
        guide: "wo404",
        ...(tour
          ? { id: tour.payoutRoundId }
          : { productName: "AI 스마트팜 컨테이너 1호" }),
      });
    const url = new URL(path, window.location.origin);
    if (import.meta.env.DEV) url.port = "3002";
    return (
      <div className="demo-guide-next">
        <p>다음은 사업을 마친 푸른결 종목의 분배금 지급이에요.</p>
        <a href={url.href}>다음 · 푸른결 분배금 지급</a>
      </div>
    );
  }
  return null;
}
