import { GuideFocus } from "@/shared/GuideFocus";
import "@/shared/guide-focus.css";

const readOffering = [
  {
    selector: ".biz-photo",
    heading: "청약하기 전에 사업을 살펴봐요",
    tip: "사업 소개, 모집 조건, 수익 구조와 투자 위험을 확인해 보세요.",
    scrollHint: "아래로 스크롤해 사업 내용을 읽어 보세요",
  },
];
const proceedToDisclosure = [
  {
    selector: ".biz-cta .biz-go",
    heading: "투자설명서 확인하기",
    tip: "투자설명서 확인하고 청약하기를 눌러 공시 서류를 확인해요.",
  },
];
const chooseAnotherOffering = [
  {
    selector: "[data-guide-back-to-offerings]",
    heading: "이미 청약한 상품이에요",
    tip: "왼쪽 위 뒤로 가기를 눌러 목록으로 돌아가고, 아직 신청하지 않은 상품을 골라 주세요.",
  },
];
const offeringClosed = [
  {
    selector: "[data-guide-back-to-offerings]",
    heading: "지금은 청약할 수 없어요",
    tip: "왼쪽 위 뒤로 가기를 눌러 목록으로 돌아가고, 접수 중인 다른 상품을 골라 주세요.",
  },
];
const selectOffering = [
  {
    selector: '.sub-tabs [aria-selected="true"]',
    placement: "left" as const,
    heading: "다른 청약 상품 고르기",
    tip: "목록에서 아직 신청하지 않은 접수 중 상품을 하나 고르면 청약 안내가 이어져요.",
  },
];

export function ReviewerOfferingGuide({
  hasRead,
  subscribed,
  open,
}: {
  hasRead: boolean;
  subscribed: boolean;
  open: boolean;
}) {
  const targets = subscribed
    ? chooseAnotherOffering
    : !open
      ? offeringClosed
      : hasRead
        ? proceedToDisclosure
        : readOffering;
  return (
    <GuideFocus title="2단계 · MTS 청약" targets={targets} waitForSplash />
  );
}

export function ReviewerOfferingListGuide() {
  return (
    <GuideFocus
      title="2단계 · MTS 청약"
      targets={selectOffering}
      waitForSplash
    />
  );
}
