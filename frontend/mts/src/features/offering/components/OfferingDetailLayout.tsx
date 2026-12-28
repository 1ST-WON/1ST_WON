import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { formatCompactWon, formatWon } from "@/shared/lib/money";
import { offeringLabel } from "../mocks/offerings";
import type { OfferingStatus } from "../mocks/offerings";

const tabs = [
  ["biz", "사업"],
  ["company", "기업"],
  ["deal", "수익·계약"],
  ["risk", "투자 위험"],
  ["docs", "공시"],
] as const;

type SectionKey = (typeof tabs)[number][0];

export function useOfferingDetailTabs() {
  const [active, setActive] = useState<SectionKey>("biz");
  const scroller = useRef<HTMLDivElement>(null);
  const tabBar = useRef<HTMLElement>(null);
  const sections = useRef<Partial<Record<SectionKey, HTMLElement | null>>>({});

  function onScroll() {
    const box = scroller.current;
    if (!box) return;
    const line = box.scrollTop + (tabBar.current?.offsetHeight ?? 0) + 24;
    let current: SectionKey = "biz";
    for (const [key] of tabs) {
      if ((sections.current[key]?.offsetTop ?? Infinity) <= line) current = key;
    }
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4)
      current = "docs";
    setActive(current);
  }

  function jump(key: SectionKey) {
    const box = scroller.current;
    const target = sections.current[key];
    if (!box || !target) return;
    setActive(key);
    box.scrollTo({
      top: target.offsetTop - (tabBar.current?.offsetHeight ?? 0),
      behavior: "smooth",
    });
  }

  function registerSection(key: SectionKey, element: HTMLElement | null) {
    sections.current[key] = element;
  }

  return { active, jump, onScroll, scroller, registerSection, tabBar };
}

export function OfferingDetailTabs({
  active,
  jump,
  tabBar,
}: Pick<
  ReturnType<typeof useOfferingDetailTabs>,
  "active" | "jump" | "tabBar"
>) {
  return (
    <nav className="biz-tabs" ref={tabBar} aria-label="사업 상세 목차">
      {tabs.map(([key, label]) => (
        <button
          type="button"
          key={key}
          aria-current={active === key ? "true" : undefined}
          onClick={() => jump(key)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}

export function OfferingDetailHero({
  image,
  status,
  badge = offeringLabel(status),
  eyebrow,
  headline,
  subtitle,
  tagline,
  unit,
  unitPrice,
  target,
  period,
  children,
}: {
  image: string;
  status: OfferingStatus;
  badge?: string;
  eyebrow: string;
  headline: string;
  subtitle?: string;
  tagline?: string;
  unit: string;
  unitPrice: bigint;
  target: bigint;
  period: string;
  children?: ReactNode;
}) {
  return (
    <section className="biz-hero">
      <div className="biz-photo">
        <img src={`${import.meta.env.BASE_URL}${image}`} alt="" />
        <span className={`biz-badge ${status}`}>{badge}</span>
      </div>
      <div className="biz-intro">
        <p className="biz-eyebrow">{eyebrow}</p>
        <h2>
          {headline.split("\n").map((line, index) => (
            <span key={index}>
              {index > 0 && <br />}
              {line}
            </span>
          ))}
        </h2>
        {subtitle && <p className="biz-sub">{subtitle}</p>}
        {tagline && <p className="biz-tagline">{tagline}</p>}
        <div className="biz-stats">
          <div>
            <small>1{unit} 가격</small>
            <strong>{formatWon(unitPrice)}</strong>
          </div>
          <div>
            <small>목표 모집액</small>
            <strong>{formatCompactWon(target)}</strong>
          </div>
        </div>
        <p className="biz-period">{period}</p>
      </div>
      {children}
    </section>
  );
}

export function OfferingHeading({
  no,
  children,
}: {
  no: string;
  children: ReactNode;
}) {
  return (
    <h2 className="biz-heading">
      <span className="biz-num">{no}</span>
      {children}
    </h2>
  );
}
