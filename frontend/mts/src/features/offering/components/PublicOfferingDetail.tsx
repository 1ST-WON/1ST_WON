import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/hooks/useAuth";
import PublicSubscriptionFlow from "./PublicSubscriptionFlow";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { Icon } from "@/shared/components/Icon";
import { StatusBar } from "@/shared/components/MtsNavigation";
import { ReadState } from "@/shared/components/ReadState";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { formatInteger, formatWon } from "@/shared/lib/money";
import { getDisclosurePdf, getPublicOffering } from "../api/publicOfferings";
import { offeringDate } from "./PublicOfferingList";
import "./subscription-detail.css";

function PdfPreview({ pdf }: { pdf: Blob }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const download = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(pdf);
    frame.current?.setAttribute("src", url);
    download.current?.setAttribute("href", url);
    return () => URL.revokeObjectURL(url);
  }, [pdf]);

  return (
    <>
      <iframe
        ref={frame}
        title="투자설명서 PDF 미리보기"
        width="100%"
        height="400"
      />
      <a ref={download} download="disclosure.pdf">
        투자설명서 PDF 저장
      </a>
    </>
  );
}

export default function PublicOfferingDetail({ id }: { id: string }) {
  const router = useNavigate();
  const { state } = useLocation();
  const { navigate } = useTokenList();
  const [showPdf, setShowPdf] = useState(false);
  const [showApplication, setShowApplication] = useState(false);
  const { session } = useAuth();
  const detail = useMtsRead(["offering", id], (token, signal) =>
    getPublicOffering(token, id, signal),
  );
  const item = detail.data;
  const disclosure = useMtsRead(
    ["offering", id, "pdf", item?.disclosureVersion ?? ""],
    (token, signal) => getDisclosurePdf(token, id, signal),
    showPdf && detail.isSuccess,
  );

  return (
    <div className="biz-detail">
      <header className="biz-bar">
        <StatusBar page="detail" />
        <div>
          <button
            aria-label="청약 목록으로"
            onClick={() =>
              state?.fromOfferingList
                ? void router(-1)
                : navigate("subscriptions")
            }
          >
            <Icon name="back" size={26} />
          </button>
          <h1>사업 상세</h1>
        </div>
      </header>
      <div className="biz-scroll">
        {item ? (
          <>
            <section className="biz-hero">
              <div className="biz-photo">
                <img
                  src={`${import.meta.env.BASE_URL}images/subscription-apply.png`}
                  alt=""
                />
                <span className="biz-badge">공개 공모</span>
              </div>
              <div className="biz-intro">
                <p className="biz-eyebrow">투자계약증권</p>
                <h2>{item.title}</h2>
                <div className="biz-stats">
                  <div>
                    <small>1좌 가격</small>
                    <strong>{formatWon(BigInt(item.unitPrice))}</strong>
                  </div>
                  <div>
                    <small>목표 모집 좌수</small>
                    <strong>
                      {formatInteger(BigInt(item.targetQuantity))}좌
                    </strong>
                  </div>
                </div>
                <p className="biz-period">
                  모집 기간 {offeringDate.format(new Date(item.opensAt))} ~{" "}
                  {offeringDate.format(new Date(item.closesAt))}
                </p>
              </div>
            </section>
            <nav className="biz-tabs" aria-label="사업 상세 목차">
              <a
                href="#offering-risk"
                onClick={(event) => {
                  event.preventDefault();
                  document.getElementById("offering-risk")?.scrollIntoView();
                }}
              >
                투자 위험
              </a>
              <a
                href="#offering-disclosure"
                onClick={(event) => {
                  event.preventDefault();
                  document
                    .getElementById("offering-disclosure")
                    ?.scrollIntoView();
                }}
              >
                공시
              </a>
            </nav>
            <section className="biz-section" id="offering-risk">
              <h2 className="biz-heading">투자 위험</h2>
              <p>{item.riskSummary ?? "등록된 위험 요약이 없어요."}</p>
            </section>
            <section className="biz-section" id="offering-disclosure">
              <h2 className="biz-heading">공시</h2>
              <p>투자설명서 버전 {item.disclosureVersion}</p>
              <button
                className="small-action"
                aria-expanded={showPdf}
                onClick={() => setShowPdf((value) => !value)}
              >
                {showPdf ? "투자설명서 닫기" : "투자설명서 PDF 열기"}
              </button>
              {showPdf &&
                (disclosure.data ? (
                  <PdfPreview pdf={disclosure.data} />
                ) : (
                  <ReadState
                    pending={disclosure.isPending}
                    error={disclosure.error}
                    onLogin={() => navigate("auth")}
                    onRetry={() => void disclosure.refetch()}
                    missing="공개된 투자설명서 PDF가 없어요."
                  />
                ))}
              {showPdf && disclosure.data && (
                <button
                  className="small-action"
                  onClick={() => setShowApplication(true)}
                >
                  설명서·위험 확인
                </button>
              )}
            </section>
          </>
        ) : (
          <ReadState
            pending={detail.isPending}
            error={detail.error}
            onLogin={() => navigate("auth")}
            onRetry={() => void detail.refetch()}
            missing="공모를 찾을 수 없어요."
          />
        )}
      </div>
      {item && session && (
        <>
          {!showPdf && (
            <footer className="biz-cta">
              <button
                className="biz-go"
                onClick={() => {
                  setShowPdf(true);
                  document
                    .getElementById("offering-disclosure")
                    ?.scrollIntoView();
                }}
              >
                투자설명서 확인하고 청약하기
              </button>
            </footer>
          )}
          <PublicSubscriptionFlow
            key={`${session.id}:${item.offeringId}:${item.disclosureVersion}`}
            offering={item}
            open={showApplication}
            onClose={() => setShowApplication(false)}
            onLogin={() => navigate("auth")}
            onViewHistory={() =>
              void router("/subscriptions?tab=mine", { replace: true })
            }
            onRefreshDisclosure={() => {
              setShowApplication(false);
              setShowPdf(false);
              void detail.refetch();
            }}
          />
        </>
      )}
    </div>
  );
}
