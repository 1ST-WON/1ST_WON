import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { GuideFocus } from "@/shared/GuideFocus";
import { WorkspaceDialog } from "@/shared/ui/WorkspacePanels";
import { primaryButtonClass } from "@/shared/ui/form";
import {
  ReviewerTourContext,
  reviewerPayoutGuide,
  reviewerPayoutPath,
  reviewerTourSeenKey,
} from "./reviewerTourState";
import "@/shared/guide-focus.css";

type Step = "intro" | "review" | "publish" | "off";

const reviewMenu = [
  {
    selector: "[data-reviewer-compact-link]",
    heading: "사업 심사 관리 열기",
    tip: "가이드 버튼을 눌러 해당 화면으로 이동해요.",
  },
  {
    selector: '[data-reviewer-menu-link="/applications"]',
    heading: "사업 심사 관리 열기",
    tip: "신청받은 사업의 요약과 증빙을 확인하는 화면이에요.",
  },
  {
    selector: '[data-reviewer-menu="업무관리"]',
    heading: "업무관리 메뉴 열기",
    tip: "상단 업무관리에 마우스를 올려 보세요. 눌러서 열 수도 있어요.",
  },
];
const reviewTargets = [
  {
    selector: "[data-reviewer-risk-pending]",
    heading: "AI 에이전트가 분석하고 있어요",
    tip: "사업 계획, 자금 사용 계획, 제출 서류를 검토하고 있어요. 결과가 나오면 이곳에서 안내할게요.",
    preferBeside: true,
    reveal: true,
  },
  {
    selector: "[data-reviewer-risk-result]",
    heading: "AI가 찾은 위험 요인 살펴보기",
    tip: "예비 위험도와 평가 근거, 추가 확인 사항을 읽어 보세요. 확인을 누르면 청약 시연으로 넘어가요.",
    confirm: true,
    preferBeside: true,
    reveal: true,
  },
  {
    selector: "[data-reviewer-risk-error]",
    heading: "진단 결과를 불러오지 못했어요",
    tip: "다시 진단하거나 확인을 눌러 청약 시연을 계속할 수 있어요.",
    confirm: true,
    preferBeside: true,
    reveal: true,
  },
  {
    selector: "[data-reviewer-risk]",
    heading: "사업 심사 AI 에이전트",
    tip: "사업 요약, 자금 사용 계획, 증빙 유형을 검토해 예비 위험도를 제시해요. 위험도 진단하기를 눌러 보세요.",
  },
  {
    selector: "[data-reviewer-review-list] table",
    firstColumn: true,
    heading: "신청 정보 선택하기",
    tip: "신청번호 열에서 아직 체험하지 않은 항목을 골라 눌러 보세요.",
  },
];
const productMenu = [
  {
    selector: "[data-reviewer-compact-link]",
    heading: "공모상품 공개 관리 열기",
    tip: "가이드 버튼을 눌러 해당 화면으로 이동해요.",
  },
  {
    selector: '[data-reviewer-menu-link="/offerings"]',
    heading: "공모상품 공개 관리 열기",
    tip: "심사와 발행 준비를 마친 공모를 투자자에게 공개하는 화면이에요.",
  },
  {
    selector: '[data-reviewer-menu="상품관리"]',
    heading: "상품관리 메뉴 열기",
    tip: "상단 상품관리에 마우스를 올려 보세요. 눌러서 열 수도 있어요.",
  },
];
const publicationTargets = [
  {
    selector: "[data-reviewer-publish-confirm]",
    heading: "청약 시작 확인",
    tip: "청약 시작을 한 번 더 눌러 이 상품을 MTS에 공개해요.",
  },
  {
    selector: "[data-reviewer-mts-link]",
    heading: "MTS에서 확인하기",
    tip: "방금 공개한 상품을 투자자 화면에서 열어요.",
  },
  {
    selector: "[data-reviewer-publish]",
    reveal: true,
    heading: "청약 시작하기",
    tip: "공모상품 공개 상세의 모집 조건을 보고 청약 시작을 눌러요.",
  },
];

const publicationList = {
  selector: "[data-reviewer-publication-list] table",
  firstColumn: true,
  heading: "공모상품 선택하기",
  tip: "상품번호 열에서 원하는 공모를 골라 보세요. 청약 시작을 체험하려면 공개 대기 상품을 선택해 주세요.",
};
const payoutMenu = [
  {
    selector: "[data-reviewer-compact-payout]",
    heading: "분배금 지급 관리 열기",
    tip: "가이드 버튼을 눌러 분배금 지급 화면으로 이동해요.",
  },
  {
    selector: '[data-reviewer-menu-link="/distribution-payouts"]',
    heading: "분배금 지급 관리 열기",
    tip: "지급할 분배 회차와 처리 상태를 확인하는 화면이에요.",
  },
  {
    selector: '[data-reviewer-menu="권리·사업관리"]',
    heading: "권리·사업관리 메뉴 열기",
    tip: "상단 메뉴에 마우스를 올리거나 눌러서 분배금 지급 관리를 찾아요.",
  },
];

export function ReviewerTour({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const [step, setStep] = useState<Step>(() =>
    sessionStorage.getItem(reviewerTourSeenKey) ? "off" : "intro",
  );
  const params = new URLSearchParams(search);
  const payout = params.get("guide") === reviewerPayoutGuide;
  const payoutMenuActive = payout && pathname === "/dashboard";
  const [payoutMenuDismissed, setPayoutMenuDismissed] = useState(false);
  const dashboard = pathname === "/dashboard" && !payout;
  const reviewing = pathname === "/applications";
  const publishing = !payout && step === "publish" && pathname === "/offerings";
  const offeringSelected = Boolean(params.get("id"));

  function start() {
    sessionStorage.setItem(reviewerTourSeenKey, "1");
    setStep("review");
  }

  function dismiss() {
    sessionStorage.setItem(reviewerTourSeenKey, "1");
    setStep("off");
  }

  return (
    <ReviewerTourContext.Provider value={{ publishing }}>
      {children}
      {payoutMenuActive && !payoutMenuDismissed && (
        <>
          <Link
            to={reviewerPayoutPath(params)}
            data-reviewer-compact-payout
            className="fixed right-4 bottom-4 z-40 rounded-lg bg-navy px-4 py-3 font-bold text-white xl:hidden"
          >
            분배금 지급 관리 열기
          </Link>
          <GuideFocus
            title="4단계 · 분배금 지급"
            targets={payoutMenu}
            onClose={() => setPayoutMenuDismissed(true)}
          />
        </>
      )}
      {dashboard && step === "off" && (
        <button
          type="button"
          className="fixed right-5 bottom-5 z-40 rounded-full bg-navy px-5 py-3 text-sm font-bold text-white shadow-lift"
          onClick={() => setStep("intro")}
        >
          시연 가이드
        </button>
      )}
      {dashboard && step === "intro" && (
        <WorkspaceDialog title="1ST_WON 시연 가이드" onClose={dismiss}>
          <p className="mb-5 text-body leading-relaxed">
            투자계약증권이 심사를 거쳐 투자자에게 공개되는 과정을 체험해 보세요.
            강조된 메뉴와 버튼을 따라 사업 심사, MTS 청약과 주문, 분배금 지급을
            체험해 보세요.
          </p>
          <button type="button" className={primaryButtonClass} onClick={start}>
            가이드 시작하기
          </button>
        </WorkspaceDialog>
      )}
      {!payout &&
        ((step === "review" && !reviewing) ||
          (step === "publish" && !publishing)) && (
          <Link
            to={step === "review" ? "/applications" : "/offerings"}
            data-reviewer-compact-link
            className="fixed right-4 bottom-4 z-40 rounded-lg bg-navy px-4 py-3 font-bold text-white xl:hidden"
          >
            {step === "review"
              ? "사업 심사 관리 열기"
              : "공모상품 공개 관리 열기"}
          </Link>
        )}
      {!payout && step === "review" && (
        <GuideFocus
          title="1단계 · 사업 심사"
          targets={reviewing ? reviewTargets : reviewMenu}
          onClose={dismiss}
          onConfirm={() => setStep("publish")}
        />
      )}
      {!payout && step === "publish" && (
        <GuideFocus
          title="2단계 · 공모 공개와 청약"
          targets={
            publishing
              ? offeringSelected
                ? [...publicationTargets, publicationList]
                : [publicationList]
              : productMenu
          }
          onClose={dismiss}
        />
      )}
    </ReviewerTourContext.Provider>
  );
}
