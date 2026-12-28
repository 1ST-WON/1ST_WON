import { useState, type UIEvent } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { Icon } from "@/shared/components/Icon";
import { StatusBar } from "@/shared/components/MtsNavigation";
import { ReadState } from "@/shared/components/ReadState";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { amountForUnits, formatInteger, formatWon } from "@/shared/lib/money";
import { getDisclosurePdf, getPublicOffering } from "../api/publicOfferings";
import {
  hasAcceptedSubscription,
  listSubscriptions,
} from "../api/subscriptions";
import { offeringDay } from "../mocks/offerings";
import { showcaseOffering } from "../mocks/showcase";
import {
  OfferingDetailHero,
  OfferingDetailTabs,
  OfferingHeading,
  useOfferingDetailTabs,
} from "./OfferingDetailLayout";
import PdfPreview from "./PdfPreview";
import PublicSubscriptionFlow from "./PublicSubscriptionFlow";
import type { SubscriptionHistoryState } from "./MySubscriptionHistory";
import { ReviewerOfferingGuide } from "./ReviewerOfferingGuide";
import {
  ShowcaseBusiness,
  ShowcaseCompany,
  ShowcaseContract,
  ShowcaseDisclosureGuide,
  ShowcaseRisks,
} from "./ShowcaseOfferingSections";
import "./subscription-detail.css";

export default function PublicOfferingDetail({ id }: { id: string }) {
  const router = useNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const reviewing = params.get("guide") === "reviewer";
  const [hasRead, setHasRead] = useState(false);
  const { asOf } = useTokenList();
  const { active, jump, onScroll, scroller, registerSection, tabBar } =
    useOfferingDetailTabs();
  const [showPdf, setShowPdf] = useState(false);
  const [showApplication, setShowApplication] = useState(false);
  const [requestedReadinessPdf, setRequestedReadinessPdf] = useState(false);
  const { session } = useAuth();
  const login = () => void router("/auth", { state: { fromMts: true } });
  const detail = useMtsRead(["offering", id], (token, signal) =>
    getPublicOffering(token, id, signal),
  );
  const item = detail.isError ? undefined : detail.data;
  const subscriptions = useMtsRead(["subscriptions", id, 0], (token, signal) =>
    listSubscriptions(token, 0, signal, id),
  );
  const subscribed = hasAcceptedSubscription(subscriptions.data?.items ?? []);
  const showcase = showcaseOffering(id);
  const disclosure = useMtsRead(
    ["offering", id, "pdf", item?.disclosureVersion ?? ""],
    (token, signal) => getDisclosurePdf(token, id, signal),
    (showPdf || requestedReadinessPdf) && detail.isSuccess,
  );
  const opens = item ? Date.parse(item.opensAt) : NaN;
  const closes = item ? Date.parse(item.closesAt) : NaN;
  const status = asOf < opens ? "예정" : asOf < closes ? "진행중" : "마감";
  const open = status === "진행중";
  const pdf = disclosure.isSuccess ? disclosure.data : undefined;
  const canPreviewShowcasePdf =
    Boolean(showcase) && String(item?.disclosureVersion) === "1";
  const bundledDisclosure = useMtsRead(
    ["offering", id, "showcase-pdf"],
    async (_token, signal) => {
      const response = await fetch(
        `${import.meta.env.BASE_URL}showcase-pdf/${id}/1.pdf`,
        { signal },
      );
      if (
        !response.ok ||
        response.headers.get("content-type")?.split(";")[0] !==
          "application/pdf"
      ) {
        throw new Error("시연용 투자설명서 PDF를 불러올 수 없어요.");
      }
      return response.blob();
    },
    (showPdf || requestedReadinessPdf) &&
      canPreviewShowcasePdf &&
      disclosure.isError,
  );
  const target = item
    ? amountForUnits(BigInt(item.unitPrice), BigInt(item.targetQuantity))
    : BigInt(0);

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    onScroll();
    if (!reviewing || hasRead) return;
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
    if (scrollTop >= Math.min(144, scrollHeight - clientHeight)) {
      setHasRead(true);
    }
  }

  const showcasePdf = canPreviewShowcasePdf
    ? bundledDisclosure.data
    : undefined;
  const displayPdf = pdf ?? showcasePdf;
  const documentContents = displayPdf ? (
    <>
      {!pdf && (
        <p className="biz-note plain">
          프런트에 포함된 가상 시연용 투자설명서예요. 청약하려면 서버에 등록된
          설명서를 확인해야 해요.
        </p>
      )}
      <PdfPreview pdf={displayPdf} />
      {!pdf && (
        <button type="button" onClick={() => void disclosure.refetch()}>
          서버 설명서 다시 불러오기
        </button>
      )}
    </>
  ) : bundledDisclosure.isFetching ? (
    <p role="status">시연용 투자설명서를 불러오는 중이에요.</p>
  ) : (
    <ReadState
      pending={disclosure.isPending}
      error={disclosure.error}
      onLogin={login}
      onRetry={() => void disclosure.refetch()}
      missing="공개된 투자설명서 PDF가 없어요."
    />
  );

  return (
    <div className="biz-detail">
      <header className="biz-bar" inert={showApplication}>
        <StatusBar page="detail" />
        <div>
          <button
            type="button"
            aria-label="청약 목록으로"
            data-guide-back-to-offerings
            onClick={() =>
              state?.fromOfferingList
                ? void router(-1)
                : void router(
                    reviewing
                      ? "/subscriptions?catalog=public&guide=reviewer"
                      : "/subscriptions?catalog=public",
                  )
            }
          >
            <Icon name="back" size={26} />
          </button>
          <h1>사업 상세</h1>
        </div>
      </header>
      <div
        className="biz-scroll"
        ref={scroller}
        onScroll={handleScroll}
        inert={showApplication}
      >
        {item ? (
          <>
            <OfferingDetailHero
              image={`images/${showcase?.image ?? "subscription-apply.png"}`}
              status={status}
              eyebrow={
                showcase
                  ? `${showcase.category} · ${showcase.company}`
                  : "투자계약증권"
              }
              headline={showcase?.headline ?? item.title}
              subtitle={showcase ? item.title : undefined}
              tagline="투자계약증권 · 사업 성과에 따른 이익 배분"
              unit="좌"
              unitPrice={BigInt(item.unitPrice)}
              target={target}
              period={`청약 기간 ${offeringDay(opens)} ~ ${offeringDay(closes)} · 목표 ${formatInteger(BigInt(item.targetQuantity))}좌`}
            />

            <OfferingDetailTabs active={active} jump={jump} tabBar={tabBar} />

            <section
              className="biz-section"
              ref={(el) => registerSection("biz", el)}
            >
              <OfferingHeading no="01">무엇으로 수익을 내나요?</OfferingHeading>
              <p className="biz-note">
                <Icon name="info" size={16} />이 사업의 계약상 성과에 투자해요.
                원금과 수익은 보장되지 않아요.
              </p>
              {showcase ? (
                <ShowcaseBusiness showcase={showcase} />
              ) : (
                <p className="biz-text">
                  사업 개요와 자금 사용 계획은 공시된 투자설명서에서 확인할 수
                  있어요.
                </p>
              )}
            </section>

            <section
              className="biz-section"
              ref={(el) => registerSection("company", el)}
            >
              <OfferingHeading no="02">어떤 기업이 실행하나요?</OfferingHeading>
              {showcase ? (
                <ShowcaseCompany showcase={showcase} />
              ) : (
                <p className="biz-text">
                  발행인 정보는 공시된 투자설명서에서 확인해 주세요.
                </p>
              )}
            </section>

            <section
              className="biz-section"
              ref={(el) => registerSection("deal", el)}
            >
              <OfferingHeading no="03">
                수익은 어떻게 배분받나요?
              </OfferingHeading>
              <div className="biz-panel">
                <h3>모집 조건</h3>
                <p>
                  {formatWon(BigInt(item.unitPrice))}에 1좌를 청약할 수 있고,
                  목표 모집액은 {formatWon(target)}이에요. 자세한 조건은
                  투자설명서에서 확인해 주세요.
                </p>
              </div>
              {showcase && <ShowcaseContract showcase={showcase} />}
            </section>

            <section
              className="biz-section"
              ref={(el) => registerSection("risk", el)}
            >
              <OfferingHeading no="04">어떤 위험이 있나요?</OfferingHeading>
              <div className="biz-panel">
                <h3>투자 위험</h3>
                <p>{item.riskSummary ?? "등록된 위험 요약이 없어요."}</p>
              </div>
              {showcase && <ShowcaseRisks showcase={showcase} />}
            </section>

            <section
              className="biz-section biz-last"
              ref={(el) => registerSection("docs", el)}
            >
              <OfferingHeading no="05">어떤 서류를 확인하나요?</OfferingHeading>
              <button
                type="button"
                className="biz-doc"
                aria-expanded={showPdf}
                onClick={() => setShowPdf((value) => !value)}
              >
                <span className="biz-doc-icon">
                  <Icon name="receipt" size={23} />
                </span>
                <span>
                  <strong>투자설명서 PDF</strong>
                  <small>공시 버전 {item.disclosureVersion}</small>
                </span>
                <em>{showPdf ? "닫기" : "보기"}</em>
              </button>
              {showPdf && documentContents}
              {showcase && <ShowcaseDisclosureGuide showcase={showcase} />}
            </section>
          </>
        ) : (
          <ReadState
            pending={detail.isPending}
            error={detail.error}
            onLogin={login}
            onRetry={() => void detail.refetch()}
            missing="공모를 찾을 수 없어요."
          />
        )}
      </div>
      {reviewing &&
        item &&
        session &&
        !subscriptions.isPending &&
        !showApplication && (
          <ReviewerOfferingGuide
            hasRead={hasRead}
            subscribed={subscribed}
            open={open}
          />
        )}
      {item && session && (
        <>
          <footer className="biz-cta" inert={showApplication}>
            <button
              type="button"
              className="biz-go"
              disabled={!subscribed && (!open || subscriptions.isPending)}
              onClick={() => {
                if (subscribed) {
                  void router("/subscriptions?tab=mine&catalog=public");
                } else {
                  setShowApplication(true);
                }
              }}
            >
              {subscribed
                ? "이미 청약했어요 · 내역 보기"
                : status === "예정"
                  ? `${offeringDay(opens)} 청약 시작`
                  : status === "마감"
                    ? "청약 마감"
                    : showPdf && pdf
                      ? "설명서·위험 확인"
                      : "투자설명서 확인하고 청약하기"}
            </button>
          </footer>
          <PublicSubscriptionFlow
            key={`${session.id}:${item.offeringId}:${item.disclosureVersion}`}
            offering={item}
            issuer={showcase?.company}
            open={showApplication && open}
            onClose={() => {
              setShowApplication(false);
              setRequestedReadinessPdf(false);
            }}
            guided={reviewing}
            document={{
              opened: requestedReadinessPdf && Boolean(displayPdf),
              serverReady: requestedReadinessPdf && Boolean(pdf),
              previewOnly:
                requestedReadinessPdf && !pdf && Boolean(showcasePdf),
              details: documentContents,
              onOpen: () => setRequestedReadinessPdf(true),
            }}
            onLogin={login}
            onViewHistory={(subscriptionId) =>
              void router("/subscriptions?tab=mine&catalog=public", {
                replace: true,
                state: {
                  receipt: {
                    subscriptionId,
                    offeringId: item.offeringId,
                    title: item.title,
                    guided: reviewing,
                  },
                } satisfies SubscriptionHistoryState,
              })
            }
            onRefreshDisclosure={() => {
              setShowApplication(false);
              setShowPdf(false);
              setRequestedReadinessPdf(false);
              void detail.refetch();
            }}
          />
        </>
      )}
    </div>
  );
}
