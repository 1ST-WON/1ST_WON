import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { ReadState } from "@/shared/components/ReadState";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { wattOn } from "@/shared/api/wattOn";
import { getDisclosurePdf, getPublicOffering } from "../api/publicOfferings";
import PdfPreview from "./PdfPreview";
import { listSubscriptions } from "../api/subscriptions";
import { Icon } from "@/shared/components/Icon";
import { StatusBar } from "@/shared/components/MtsNavigation";
import {
  amountForUnits,
  formatCompactWon as raised,
  formatInteger,
  formatWon as won,
  percentageText,
} from "@/shared/lib/money";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { useOfferingDemo } from "../hooks/offeringContext";
import type { Acknowledgement } from "../hooks/offeringContext";
import { offeringDay as md, offeringLabel } from "../mocks/offerings";
import ReadinessPage from "./ReadinessPage";
import Simulator from "./Simulator";
import SubscriptionTicket from "./SubscriptionTicket";
import "./subscription-detail.css";

const tabs = [
  ["biz", "사업"],
  ["company", "기업"],
  ["deal", "수익·계약"],
  ["risk", "투자 위험"],
  ["docs", "공시"],
] as const;
type SectionKey = (typeof tabs)[number][0];

function Heading({ no, children }: { no: string; children: ReactNode }) {
  return (
    <h2 className="biz-heading">
      <span className="biz-num">{no}</span>
      {children}
    </h2>
  );
}

export default function SubscriptionDetail({ id }: { id: string }) {
  const { navigate, notify, favorites, toggleFavorite, asOf } = useTokenList();
  const demo = useOfferingDemo();
  const actual = id === wattOn.mockId;
  const router = useNavigate();
  const { session } = useAuth();
  const login = () => void router("/auth", { state: { fromMts: true } });
  const publicOffering = useMtsRead(
    ["offering", wattOn.offeringId],
    (token, signal) => getPublicOffering(token, wattOn.offeringId, signal),
    actual,
  );
  const offering = publicOffering.isError ? undefined : publicOffering.data;
  const subscriptions = useMtsRead(
    ["subscriptions", wattOn.offeringId, 0],
    (token, signal) => listSubscriptions(token, 0, signal, wattOn.offeringId),
    actual,
  );
  const [pdfRequested, setPdfRequested] = useState(false);
  const pdf = useMtsRead(
    ["offering", wattOn.offeringId, "pdf", offering?.disclosureVersion ?? ""],
    (token, signal) => getDisclosurePdf(token, wattOn.offeringId, signal),
    actual && pdfRequested && Boolean(offering),
  );
  const item = demo.items.find((entry) => entry.id === id);
  const liked = favorites.includes(id);
  const subscribed = actual
    ? subscriptions.data?.items.some((record) =>
        ["RECEIVED", "VALID", "ALLOCATED", "COMPLETED"].includes(record.status),
      )
    : demo.applications.some((record) => record.productId === id);
  const [active, setActive] = useState<SectionKey>("biz");
  const [step, setStep] = useState<"confirm" | "ticket" | null>(null);
  const [ack, setAck] = useState<Acknowledgement | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const tabBar = useRef<HTMLElement>(null);
  const sections = useRef<Partial<Record<SectionKey, HTMLElement | null>>>({});

  function onScroll() {
    const box = scroller.current;
    if (!box) return;
    const line = box.scrollTop + (tabBar.current?.offsetHeight ?? 0) + 24;
    let current: SectionKey = tabs[0][0];
    for (const [key] of tabs)
      if ((sections.current[key]?.offsetTop ?? Infinity) <= line) current = key;
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4)
      current = tabs[tabs.length - 1][0];
    setActive(current);
  }
  function jump(key: SectionKey) {
    const box = scroller.current;
    const target = sections.current[key];
    if (box && target)
      box.scrollTo({
        top: target.offsetTop - (tabBar.current?.offsetHeight ?? 0),
        behavior: "smooth",
      });
  }

  const bar = (
    <header className="biz-bar">
      <StatusBar page="detail" />
      <div>
        <button
          aria-label="청약 목록으로"
          onClick={() => navigate("subscriptions")}
        >
          <Icon name="back" size={26} />
        </button>
        <h1>사업 상세</h1>
      </div>
    </header>
  );
  if (!item)
    return (
      <div className="biz-detail">
        {bar}
        <p className="biz-status" role="alert">
          청약 상품을 찾을 수 없어요.
        </p>
      </div>
    );

  const d = item.detail;
  const opens = offering ? Date.parse(offering.opensAt) : item.start;
  const closes = offering ? Date.parse(offering.closesAt) : item.end;
  const status = offering
    ? asOf < opens
      ? "예정"
      : asOf < closes
        ? "진행중"
        : "마감"
    : item.status;
  const open = status === "진행중";
  const badge = offeringLabel(status);
  const maxUnits = actual ? wattOn.subscriptionLimit : item.maxUnits;
  const unitPrice = offering ? BigInt(offering.unitPrice) : item.unitPrice;
  const target = offering
    ? amountForUnits(unitPrice, BigInt(offering.targetQuantity))
    : item.totalAmount;
  const unit = item.unitLabel;
  const sale = d.model.saleUnit || "세트";
  const maxChannel = d.business.channels
    .map((channel) => BigInt(channel[1]))
    .reduce((highest, amount) => (amount > highest ? amount : highest));
  const cta = subscribed
    ? "청약 완료"
    : open
      ? "설명서·위험 확인"
      : status === "예정"
        ? `${md(opens)} 청약 시작`
        : "청약 마감";

  return (
    <div className="biz-detail">
      {bar}
      <div
        className="biz-scroll"
        ref={scroller}
        onScroll={onScroll}
        inert={step === "confirm"}
      >
        <section className="biz-hero">
          <div className="biz-photo">
            <img src={`${import.meta.env.BASE_URL}${d.image}`} alt="" />
            <span className={"biz-badge " + status}>{badge}</span>
          </div>
          <div className="biz-intro">
            <p className="biz-eyebrow">
              {d.eyebrow} · {item.issuer}
            </p>
            <h2>
              {d.headline.split("\n").map((line, i) => (
                <span key={i}>
                  {line}
                  <br />
                </span>
              ))}
            </h2>
            <p className="biz-sub">
              {item.name} · {item.months}개월
            </p>
            <p className="biz-tagline">{d.tagline}</p>
            <div className="biz-stats">
              <div>
                <small>1{unit} 가격</small>
                <strong>{won(unitPrice)}</strong>
              </div>
              <div>
                <small>목표 모집액</small>
                <strong>{raised(target)}</strong>
              </div>
            </div>
            <p className="biz-period">
              청약 기간 {md(opens)} ~ {md(closes)} · 1인{" "}
              {formatInteger(item.minUnits)}~{formatInteger(maxUnits)}
              {unit}
            </p>
          </div>
          {actual && session && !offering && (
            <ReadState
              pending={publicOffering.isPending}
              error={publicOffering.error}
              onLogin={login}
              onRetry={() => void publicOffering.refetch()}
              missing="공개된 WattON 공모를 찾을 수 없어요."
            />
          )}
        </section>

        <nav className="biz-tabs" ref={tabBar} aria-label="사업 상세 목차">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              aria-current={active === key ? "true" : undefined}
              onClick={() => jump(key)}
            >
              {label}
            </button>
          ))}
        </nav>

        <section
          className="biz-section"
          ref={(el) => {
            sections.current.biz = el;
          }}
        >
          <Heading no="01">무엇으로 수익을 내나요?</Heading>
          <p className="biz-note">
            <Icon name="info" size={16} />
            {d.business.note}
          </p>
          <div className="biz-panel">
            <small>{d.business.targetLabel}</small>
            <h3>{d.business.targetTitle}</h3>
            <p>{d.business.targetBody}</p>
          </div>
          <h3 className="biz-sub-heading">{d.business.stepsTitle}</h3>
          <ol className="biz-steps">
            {d.business.steps.map((s, i) => (
              <li key={s}>
                <small>{i + 1}</small>
                {s}
              </li>
            ))}
          </ol>
          <h3 className="biz-sub-heading">{d.business.planTitle}</h3>
          <div className="biz-plan">
            <strong>{d.business.planHeadline}</strong>
            <p>{d.business.planNote}</p>
          </div>
          <p className="biz-note plain">{d.business.channelsNote}</p>
          <ul className="biz-bars">
            {d.business.channels.map(([name, sets]) => (
              <li key={name}>
                <span>{name}</span>
                <i>
                  <b
                    style={{
                      width: `${percentageText(BigInt(sets), maxChannel)}%`,
                    }}
                  />
                </i>
                <em>
                  {formatInteger(BigInt(sets))}
                  {sale}
                </em>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="biz-section"
          ref={(el) => {
            sections.current.company = el;
          }}
        >
          <Heading no="02">{d.company.title}</Heading>
          <h3 className="biz-company">{d.company.name}</h3>
          <p className="biz-facts">{d.company.facts}</p>
          <p className="biz-text">{d.company.body}</p>
          <h3 className="biz-sub-heading">{d.company.financialsTitle}</h3>
          <p className="biz-unit">{d.company.financialsUnit}</p>
          <table className="biz-table">
            <thead>
              <tr>
                {d.company.financialsHead.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.company.financials.map(([year, sales, profit]) => (
                <tr key={year}>
                  <th scope="row">{year}</th>
                  <td>{sales}</td>
                  <td>{profit}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="biz-note plain">{d.company.financialsNote}</p>
        </section>

        <section
          className="biz-section"
          ref={(el) => {
            sections.current.deal = el;
          }}
        >
          <Heading no="03">{d.deal.title}</Heading>
          <div className="biz-panel">
            <h3>{d.deal.shareTitle}</h3>
            <p>{d.deal.shareBody}</p>
          </div>
          <ol className="biz-flow">
            {d.deal.flow.map((s, i) => (
              <li
                key={s}
                className={i === d.deal.flow.length - 1 ? "last" : ""}
              >
                <small>{i + 1}</small>
                <b>{s}</b>
              </li>
            ))}
          </ol>
          <div className="biz-panel">
            <h3>{d.deal.allTitle}</h3>
            <p>
              {d.deal.allBody.split("\n\n").map((t, i) => (
                <span key={i}>
                  {t}
                  <br />
                </span>
              ))}
            </p>
          </div>

          <h3 className="biz-sub-heading">{d.deal.fundingTitle}</h3>
          <p className="biz-note plain">{d.deal.fundingNote}</p>
          <div
            className="biz-stack"
            role="img"
            aria-label={d.deal.funding
              .map((r) => `${r[0]} ${r[2]}%`)
              .join(", ")}
          >
            {d.deal.funding.map(([name, , pct, , color]) => (
              <i
                key={name}
                className={"c-" + color}
                style={{ width: pct + "%" }}
              />
            ))}
          </div>
          <ul className="biz-legend">
            {d.deal.funding.map(([name, value, , pct, color]) => (
              <li key={name}>
                <span>
                  <i className={"c-" + color} />
                  {name}
                </span>
                <b>
                  {value}
                  <small>{pct}%</small>
                </b>
              </li>
            ))}
          </ul>

          <h3 className="biz-sub-heading">{d.deal.usesTitle}</h3>
          <p className="biz-note plain">{d.deal.usesNote}</p>
          <div
            className="biz-stack"
            role="img"
            aria-label={d.deal.uses.map((r) => `${r[0]} ${r[2]}%`).join(", ")}
          >
            {d.deal.uses.map(([name, , pct, , color]) => (
              <i
                key={name}
                className={"c-" + color}
                style={{ width: pct + "%" }}
              />
            ))}
          </div>
          <ul className="biz-legend">
            {d.deal.uses.map(([name, value, , pct, color]) => (
              <li key={name}>
                <span>
                  <i className={"c-" + color} />
                  {name}
                </span>
                <b>
                  {value}
                  <small>{pct}%</small>
                </b>
              </li>
            ))}
          </ul>
          <p className="biz-note plain">{d.deal.usesFootnote}</p>

          <div className="biz-panel biz-recovery">
            <h3>{d.deal.recoveryTitle}</h3>
            <div className="biz-pair">
              <div>
                <small>사업 손익분기</small>
                <strong>
                  {formatInteger(item.detail.model.breakEvenSets)}
                  {sale}
                </strong>
              </div>
              <div>
                <small>투자금 회수 기준</small>
                <strong>
                  {formatInteger(item.detail.model.recoverySets)}
                  {sale}
                </strong>
              </div>
            </div>
            <p>{d.deal.recoveryBody}</p>
          </div>
          <Simulator model={d.model} unitLabel={unit} />
        </section>

        <section
          className="biz-section"
          ref={(el) => {
            sections.current.risk = el;
          }}
        >
          <Heading no="04">{d.risk.title}</Heading>
          <p className="biz-text">{d.risk.intro}</p>
          <ol className="biz-list">
            {d.risk.items.map((t, i) => (
              <li key={t}>
                <small>{String(i + 1).padStart(2, "0")}</small>
                {t}
              </li>
            ))}
          </ol>
          <div className="biz-panel">
            <h3>투자 전 꼭 기억해 주세요</h3>
            <p>{d.risk.remember}</p>
          </div>
        </section>

        <section
          className="biz-section biz-last"
          ref={(el) => {
            sections.current.docs = el;
          }}
        >
          <Heading no="05">{d.docs.title}</Heading>
          <p className="biz-note plain">{d.docs.note}</p>
          <ul className="biz-docs">
            {d.docs.items.map(([title, body]) => (
              <li key={title}>
                <details>
                  <summary>
                    {title}
                    <Icon name="down" size={20} />
                  </summary>
                  <p>{body}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <footer className="biz-cta" inert={step === "confirm"}>
        <button
          className={"biz-like" + (liked ? " on" : "")}
          aria-pressed={liked}
          aria-label="관심 상품"
          onClick={() => {
            toggleFavorite(item.id);
            notify(liked ? "관심 상품에서 뺐어요." : "관심 상품에 담았어요.");
          }}
        >
          <Icon name="heart" size={26} />
        </button>
        <button
          className="biz-go"
          disabled={
            !open || subscribed || Boolean(actual && session && !offering)
          }
          onClick={() => {
            if (actual && !session) login();
            else setStep("confirm");
          }}
        >
          {cta}
        </button>
      </footer>

      {step === "confirm" && (!actual || offering) && (
        <ReadinessPage
          key={offering?.disclosureVersion ?? "demo"}
          item={item}
          onBack={() => setStep(null)}
          document={
            offering && actual
              ? {
                  version: String(offering.disclosureVersion),
                  opened: pdfRequested && Boolean(pdf.data) && !pdf.isError,
                  onOpen: () => setPdfRequested(true),
                  details:
                    pdf.data && !pdf.isError ? (
                      <PdfPreview pdf={pdf.data} />
                    ) : (
                      <ReadState
                        pending={pdf.isPending}
                        error={pdf.error}
                        onLogin={login}
                        onRetry={() => void pdf.refetch()}
                        missing="공개된 투자설명서 PDF가 없어요."
                      />
                    ),
                }
              : undefined
          }
          onNext={(value) => {
            setAck(value);
            setStep("ticket");
          }}
        />
      )}
      {step === "ticket" && ack && (!actual || offering) && (
        <SubscriptionTicket
          item={actual ? { ...item, unitPrice, maxUnits } : item}
          acknowledgement={ack}
          onClose={() => setStep(null)}
          live={
            actual && offering
              ? {
                  offering,
                  onLogin: login,
                  onRefreshDisclosure: () => {
                    setStep("confirm");
                    setPdfRequested(false);
                    void publicOffering.refetch();
                  },
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
