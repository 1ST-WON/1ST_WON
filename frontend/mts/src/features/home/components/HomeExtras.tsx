import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import "./home-extras.css";

const asset = (name: string) =>
  `${import.meta.env.BASE_URL}images/home/${name}.png`;
const BANNERS = [
  ["하루만 맡겨도 연 2.85% 1년 만기는 연 4.05%", "banner-cal"],
  ["차곡차곡 알아서 주식을 모아드려요", "banner-pig"],
  ["CMA Note 금리인상 최고금리 연 3.80%", "banner-cma"],
];
const CARDS = [
  {
    icon: asset("bee-clock"),
    title: ["2026년 연말정산", "우리투자증권에서 준비해요!"],
    sub: "2026 연금, IRP 입금방법 및 입금마감 안내",
    label: "연말정산",
  },
  {
    icon: asset("gift"),
    title: ["우리투자증권 혜택 모음 ZIP", "지금 확인해보세요!"],
    sub: "거래 수수료 혜택부터 CMA, 예금까지",
    label: "혜택 모음 ZIP",
  },
  {
    icon: `${import.meta.env.BASE_URL}images/wibee.png`,
    title: ["혜택 2배", "위비 스크래치 페이백"],
    sub: "이벤트 기간을 확인해보세요",
    label: "위비 스크래치 페이백",
  },
];
const AI = [
  ["AI가 읽어주는 종목 흐름", "AI 시그널", "ai-signal"],
  ["최근 이슈를 한 눈에", "AI 리포트", "ai-report"],
  ["왜 오르고 내릴까요?", "AI SCAN", "ai-scan"],
  ["차트로 보는 선후행 종목", "선행지표", "ai-lead"],
];

export function PromoBanner({ index }: { index: number }) {
  const [text, icon] = BANNERS[index % BANNERS.length];
  return (
    <div className="promo-banner" role="status" aria-live="off">
      <span key={index % BANNERS.length}>{text}</span>
      <img key={icon} src={asset(icon)} alt="" aria-hidden="true" />
    </div>
  );
}

export function RotatingBanner({
  className,
  start = 0,
}: {
  className: string;
  start?: number;
}) {
  const [index, setIndex] = useState(start);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(
      () => setIndex((current) => (current + 1) % BANNERS.length),
      4200,
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className={className}>
      <PromoBanner index={index} />
    </div>
  );
}

export default function HomeExtras({
  notify,
  index,
  setIndex,
}: {
  notify: (message: string) => void;
  index: number;
  setIndex: Dispatch<SetStateAction<number>>;
}) {
  const track = useRef<HTMLDivElement>(null);
  const pausedUntil = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (reduceMotion) return;
    const timer = setInterval(() => {
      if (Date.now() < pausedUntil.current) return;
      const element = track.current;
      const first = element?.firstElementChild;
      const card = element?.children[(index + 1) % CARDS.length];
      if (
        element &&
        first instanceof HTMLElement &&
        card instanceof HTMLElement
      ) {
        element.scrollTo({
          left: card.offsetLeft - first.offsetLeft,
          behavior: "smooth",
        });
      }
      setIndex((index + 1) % CARDS.length);
    }, 4200);
    return () => clearInterval(timer);
  }, [index, reduceMotion, setIndex]);

  useEffect(() => () => clearTimeout(settle.current), []);

  // 직접 넘겼을 때는 가장 가까운 카드를 현재 위치로 삼고 잠시 자동 넘김을 멈춘다.
  const onScroll = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = track.current;
      if (!el) return;
      const cards = Array.from(el.querySelectorAll<HTMLElement>(".promo-card"));
      const origin = cards[0].offsetLeft;
      let best = 0,
        gap = Infinity;
      cards.forEach((card, i) => {
        const d = Math.abs(card.offsetLeft - origin - el.scrollLeft);
        if (d < gap) {
          gap = d;
          best = i;
        }
      });
      setIndex(best);
    }, 140);
  };
  return (
    <>
      <section className="promo-zone" aria-label="혜택과 안내">
        <div
          className="promo-cards"
          ref={track}
          onScroll={onScroll}
          onPointerDown={() => {
            pausedUntil.current = Date.now() + 8000;
          }}
        >
          {CARDS.map((card) => (
            <button
              key={card.label}
              className="promo-card"
              onClick={() => notify(`${card.label} 화면은 준비 중이에요.`)}
            >
              <img src={card.icon} alt="" aria-hidden="true" />
              <strong>
                {card.title[0]}
                <br />
                {card.title[1]}
              </strong>
              <small>{card.sub}</small>
            </button>
          ))}
        </div>
        <div className="promo-dots" aria-hidden="true">
          {CARDS.map((c, i) => (
            <i key={c.label} className={i === index ? "on" : ""} />
          ))}
        </div>
      </section>

      <section className="ai-zip" aria-labelledby="ai-zip-title">
        <h2 id="ai-zip-title">우리투자증권 AI.zip</h2>
        <ul>
          {AI.map(([caption, title, icon]) => (
            <li key={title}>
              <button onClick={() => notify(`${title} 화면은 준비 중이에요.`)}>
                <img src={asset(icon)} alt="" aria-hidden="true" />
                <span>
                  <small>{caption}</small>
                  <strong>{title}</strong>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-foot" aria-label="공지와 화면 설정">
        <button
          className="notice-strip"
          onClick={() => notify("연금·IRP 입금 안내는 준비 중이에요.")}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M2.5 9.6A1.6 1.6 0 0 1 4.1 8H7v8H4.1a1.6 1.6 0 0 1-1.6-1.6z"
              fill="#3b63e8"
            />
            <path d="M8.2 8.2 18.5 3.5v17L8.2 15.8z" fill="#5b82f5" />
            <path
              d="M9 16.5v2.2a2 2 0 0 0 4 0v-1.1"
              fill="none"
              stroke="#5b82f5"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <span>2026 연금, IRP 입금방법 및 입금마감 안내</span>
        </button>
        <div className="home-settings">
          <button onClick={() => notify("화면 설정은 준비 중이에요.")}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6"
              />
            </svg>
            화면 설정
          </button>
          <i aria-hidden="true" />
          <button onClick={() => notify("간편 홈은 준비 중이에요.")}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M4 4.5h16V9h-2.2V6.8h-5.6v10.4H15v2.3H9v-2.3h2.8V6.8H6.2V9H4z"
              />
            </svg>
            간편 홈 보기
          </button>
        </div>
      </section>
    </>
  );
}
