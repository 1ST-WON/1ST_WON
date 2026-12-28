import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GuideFocus } from "./GuideFocus";
import "./guide-focus.css";

export const reviewerSell = "reviewer-sell";
export const reviewerBuy = "reviewer-buy";
export const reviewerPayout = "reviewer-payout";

const holdingTargets = [
  {
    selector: "[data-reviewer-security-detail]",
    heading: "선택한 종목의 거래 화면 열기",
    tip: "매도 가능 수량을 확인한 뒤 종목 상세를 눌러요.",
  },
  {
    selector: "[data-reviewer-sellable-holding]",
    heading: "매도할 보유 종목 고르기",
    tip: "투자계약증권 목록에서 매도 가능 수량이 있는 시연 종목을 선택해요.",
  },
];

function tradeTargets(sell: boolean) {
  return [
    {
      selector: ".ticket-receipt .ticket-submit",
      placement: "right" as const,
      heading: "접수한 주문 확인하기",
      tip: "주문 내역 보기를 눌러 방금 접수한 모의 주문을 찾아요.",
    },
    {
      selector: ".auth-primary",
      placement: "right" as const,
      label: "인증하기",
      heading: "계좌 인증 후 주문 접수",
      tip: "주문 내용과 수수료를 확인하고 인증하기를 눌러요.",
    },
    {
      selector: 'input[type="password"]',
      placement: "right" as const,
      heading: "계좌비밀번호 입력하기",
      tip: "청약 때 사용한 모의 계좌비밀번호 4자리를 입력해요.",
    },
    {
      selector: ".ticket-form .ticket-submit",
      placement: "right" as const,
      heading: sell ? "매도 주문 확인하기" : "매수 주문 확인하기",
      tip: "수량과 지정가, 예상 금액을 확인하고 주문을 계속해요.",
    },
    {
      selector: "#ticket-units",
      placement: "right" as const,
      heading: sell ? "매도 수량 정하기" : "매수 수량 정하기",
      tip: sell
        ? "매도 가능 수량 안에서 주문할 좌수를 입력해요. 시연은 1좌부터 해볼 수 있어요."
        : "주문할 좌수와 지정가를 입력해요. 시연은 1좌부터 해볼 수 있어요.",
    },
    {
      selector: ".issue-order button",
      placement: "right" as const,
      label: sell ? "매도" : "매수",
      heading: sell ? "보유 종목 매도하기" : "같은 종목 매수하기",
      tip: sell
        ? "매도를 눌러 보유 중인 수량 일부를 지정가 주문으로 내볼게요."
        : "매수를 눌러 주문을 내고 예수금이 예약되는 흐름을 살펴봐요.",
    },
    {
      selector: 'button[aria-label="발행기업 목록"]',
      placement: "right" as const,
      heading: "다른 보유 종목 골라보기",
      tip: "이 종목은 지금 주문할 수 없어요. 뒤로 가서 거래 가능한 보유 종목을 골라 주세요.",
    },
  ];
}

const sellTargets = tradeTargets(true);
const buyTargets = tradeTargets(false);
const orderListTargets = [
  {
    selector: "[data-reviewer-order-receipt]",
    placement: "left" as const,
    heading: "방금 접수한 주문이에요",
    tip: "이 주문을 눌러 주문 상태와 예약 내역을 확인해요.",
  },
];
const sellDetailTargets = [
  {
    selector: "[data-reviewer-order-reservation]",
    placement: "left" as const,
    heading: "매도 예약 수량 확인하기",
    tip: "체결되기 전까지 주문에 잡혀 있는 수량을 확인해요.",
  },
];
const buyDetailTargets = [
  {
    selector: "[data-reviewer-order-reservation]",
    placement: "left" as const,
    heading: "매수 예약 금액 확인하기",
    tip: "주문에 잡혀 있는 예수금과 주문 상태를 확인해요.",
  },
];
const payoutBalanceTargets = [
  {
    selector: "[data-reviewer-payout-balance]",
    placement: "left" as const,
    heading: "내 자산에서 분배금 입금 확인하기",
    tip: "모의 계좌 예수금과 방금 지급된 분배금을 확인하고 분배금 상세 보기를 눌러요.",
  },
];
const payoutDetailTargets = [
  {
    selector: "[data-reviewer-payout-detail]",
    placement: "left" as const,
    heading: "분배금 지급 내역 확인하기",
    tip: "지급액과 기준일 보유 수량을 확인해요.",
  },
];
const sellFollowUp = [
  {
    selector: "[data-reviewer-buy-start]",
    placement: "left" as const,
    heading: "같은 종목 매수해보기",
    tip: "강조된 버튼을 눌러 같은 종목의 매수 시연을 이어가요.",
  },
];
const buyFollowUp = [
  {
    selector: "[data-reviewer-payout-start]",
    placement: "left" as const,
    heading: "분배금 지급 시연 이어가기",
    tip: "강조된 버튼을 눌러 증권사 웹으로 이동해요.",
  },
];
const payoutFollowUp = [
  {
    selector: "[data-reviewer-tour-issuer]",
    placement: "left" as const,
    heading: "사장님 웹 둘러보기",
    tip: "강조된 버튼을 눌러 사장님 웹으로 이동해 자금조달 서비스를 둘러봐요.",
  },
];

const targets = {
  holdings: holdingTargets,
  sell: sellTargets,
  buy: buyTargets,
  orderList: orderListTargets,
  sellDetail: sellDetailTargets,
  buyDetail: buyDetailTargets,
  payoutBalance: payoutBalanceTargets,
  payoutDetail: payoutDetailTargets,
};

const followUpTargets = {
  sellDetail: sellFollowUp,
  buyDetail: buyFollowUp,
  payoutDetail: payoutFollowUp,
};

export function ReviewerLifecycleGuide({
  step,
  canContinue = true,
}: {
  step: keyof typeof targets;
  canContinue?: boolean;
}) {
  const [advancedFrom, setAdvancedFrom] = useState<keyof typeof targets>();
  const followUp =
    canContinue && step in followUpTargets
      ? followUpTargets[step as keyof typeof followUpTargets]
      : undefined;
  const advanced = advancedFrom === step;
  return (
    <GuideFocus
      key={step}
      title={
        step === "payoutBalance" || step === "payoutDetail"
          ? "4단계 · 분배금 지급"
          : "3단계 · 매수·매도 예약"
      }
      targets={advanced && followUp ? followUp : targets[step]}
      onNext={
        followUp && !advanced
          ? () => {
              setAdvancedFrom(step);
              document
                .querySelector<HTMLElement>(followUp[0].selector)
                ?.focus({ preventScroll: true });
            }
          : undefined
      }
      waitForSplash
    />
  );
}

export function ReviewerTradeStart() {
  return (
    <div className="demo-guide-next">
      <Link to={`/assets?guide=${reviewerSell}`}>
        다음 · 매수·매도 예약 체험
      </Link>
    </div>
  );
}

export function ReviewerTourComplete() {
  const issuerUrl = new URL(
    "/issuer/welcome?guide=reviewer",
    window.location.origin,
  );
  if (import.meta.env.DEV) issuerUrl.port = "3001";

  return (
    <section className="demo-guide-next" aria-label="시연 완료">
      <strong>시연을 완료했어요</strong>
      <p>
        사업 심사부터 청약, 매수·매도 예약, 분배금 입금까지 모두 확인했어요.
      </p>
      <a href={issuerUrl.href} data-reviewer-tour-issuer>
        사장님 웹으로 이동
      </a>
    </section>
  );
}

function ReviewerPayoutLink({ url }: { url: URL }) {
  const navigate = useNavigate();
  const brokerWindow = useRef<Window | null>(null);
  const origin = url.origin;

  useEffect(() => {
    function receivePayout(event: MessageEvent) {
      const reply = event.ports[0];
      if (
        !reply ||
        event.origin !== origin ||
        !brokerWindow.current ||
        event.source !== brokerWindow.current ||
        event.data?.type !== "won:reviewer-payout"
      )
        return;
      const { securityId, distribution } = event.data;
      const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
      if (
        typeof securityId !== "string" ||
        !uuid.test(securityId) ||
        typeof distribution !== "string" ||
        !uuid.test(distribution)
      )
        return;
      const query = new URLSearchParams({
        securityId,
        distribution,
        guide: reviewerPayout,
      });
      void navigate(`/assets?${query}`);
      reply.postMessage("won:reviewer-payout-received");
    }
    window.addEventListener("message", receivePayout);
    return () => window.removeEventListener("message", receivePayout);
  }, [navigate, origin]);

  return (
    <a
      href={url.href}
      data-reviewer-payout-start
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return;
        const opened = window.open(url.href, "_blank");
        if (opened) {
          brokerWindow.current = opened;
          event.preventDefault();
        }
      }}
    >
      다음 · 증권사에서 분배금 지급하기
    </a>
  );
}

export function ReviewerTradeNext({
  selling,
  securityId,
}: {
  selling: boolean;
  securityId: string;
}) {
  const params = new URLSearchParams({ guide: reviewerPayout });
  const bundle = /^ad(21|22)0002-/.exec(securityId)?.[1];
  if (bundle) params.set("bundle", bundle);
  const url = new URL(
    `${import.meta.env.DEV ? "" : "/broker"}/dashboard?${params}`,
    window.location.origin,
  );
  if (import.meta.env.DEV) url.port = "3002";

  return (
    <div className="demo-guide-next">
      {selling ? (
        <Link
          to={`/products/${securityId}?guide=${reviewerBuy}`}
          data-reviewer-buy-start
        >
          다음 · 같은 종목 매수해보기
        </Link>
      ) : (
        <ReviewerPayoutLink url={url} />
      )}
    </div>
  );
}
