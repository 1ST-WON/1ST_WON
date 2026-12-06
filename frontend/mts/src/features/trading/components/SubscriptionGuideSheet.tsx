import { useLayoutEffect, useRef } from "react";
import { Icon } from "@/shared/components/Icon";
import "./subscription-guide.css";

const steps = [
  "사업 소개와 투자 조건을 살펴봐요.",
  "설명서·위험을 확인하고 청약을 신청해요.",
  "청약 마감 후 배정·납입·환불 결과를 확인해요.",
  "발행과 계좌 반영이 확정되면 내 보유에 표시돼요.",
  "유통이 개시되면 매수·매도할 수 있어요. 거래 상대가 없으면 체결되지 않을 수 있어요.",
  "사업 성과와 계약 조건에 따라 분배 결과를 확인해요.",
];

export default function SubscriptionGuideSheet({
  onClose,
}: {
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const shell = dialog?.closest(".app-shell");
    if (!dialog || !shell) return;
    const align = () => {
      const box = shell.getBoundingClientRect();
      Object.assign(dialog.style, {
        left: box.left + "px",
        top: box.top + "px",
        width: box.width + "px",
        height: box.height + "px",
        borderRadius: getComputedStyle(shell).borderRadius,
      });
    };
    align();
    dialog.showModal();
    const observer = new ResizeObserver(align);
    observer.observe(shell);
    window.addEventListener("resize", align);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", align);
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="guide-overlay"
      aria-labelledby="guide-sheet-title"
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <section className="guide-sheet">
        <header className="guide-sheet-head">
          <span className="guide-tag">1ST WON 투자 가이드</span>
          <button
            autoFocus
            className="guide-close"
            aria-label="청약 가이드 닫기"
            onClick={onClose}
          >
            <Icon name="close" size={22} />
          </button>
        </header>
        <h2 id="guide-sheet-title">청약 가이드</h2>

        <section>
          <h3>
            <b>01</b> 사업에 투자한다는 것
          </h3>
          <p>
            기업 전체의 지분이나 제품 자체가 아니라, 계약으로 정한 특정 사업의
            성과에 따라 손익을 나누는 권리에 투자해요.
          </p>
          <p>
            대상 사업, 매출·비용의 범위, 분배 조건과 주요 위험은 상품별
            설명서에서 확인해야 해요. 토큰증권은 이런 증권의 권리를 디지털
            방식으로 기록·관리하는 형태예요.
          </p>
          <p>
            기록 방식이 사업의 성공이나 수익을 보장하지 않아요. 원금 손실이
            발생하거나 분배금이 없을 수 있어요.
          </p>
        </section>

        <section>
          <h3>
            <b>02</b> 청약부터 분배까지
          </h3>
          <ol>
            {steps.map((text, i) => (
              <li key={text}>
                <i>{i + 1}</i>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h3>
            <b>03</b> 계좌관리기관, 우리투자증권의 역할
          </h3>
          <p>
            이 서비스는 우리투자증권이 계좌관리기관 역할을 맡는 상황을
            가정했어요. 투자자별 계좌에서 증권의 보유 수량과 권리 변동을
            확인하는 과정을 보여줘요.
          </p>
          <p>
            청약 접수는 보유 확정이 아니에요. 배정·납입·발행을 거쳐 계좌에
            반영된 수량을 확인해요. 매도 주문 후에는 체결과 결제·권리이전이
            끝나야 확정 보유가 줄어들어요.
          </p>
          <p>
            계좌 기록의 관리가 사업의 성공이나 원금·수익을 보장하는 것은
            아니에요. 이 앱의 계좌부 확인은 모의 기록 대조이며 실제
            증권계좌·거래소·분산원장과 연결되어 있지 않아요.
          </p>
        </section>

        <button className="guide-confirm" onClick={onClose}>
          확인했어요
        </button>
      </section>
    </dialog>
  );
}
