import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/shared/components/Icon";
import "./growth-stories.css";

// 가상의 성장 사례. 실제 사업·수익과 무관한 읽을거리다.
const STORIES = [
  {
    id: "ongi",
    mark: "🪑",
    image: "images/growth-ongi.png",
    heroBg: "#f5e8d6",
    tag: "온기가구 · 가상의 성장 사례",
    title: "온기를 담은 가구가 일상의 공간에 닿기까지",
    text: "생활 가구 제작과 공급을 마치고 분배 결과를 확인한 가상의 사례예요.",
    category: "가구·생활",
    company: "온기가구",
    business: "생활 가구 제작 및 공급 사업",
    body: "온기가구는 지정 생활 가구의 제작과 공급 과정을 소개하는 가상의 성장 사례입니다. 생산과 납품, 사업 정산 및 분배 결과를 돌아봅니다. 실제 기업의 실적이나 미래 투자 수익을 뜻하지 않습니다.",
    period: "2025-04-01 ~ 2026-09-30",
    paid: "2026-10-15",
    steps: [
      "사용자 의견을 반영해 가구를 설계했어요",
      "제작과 공급 과정을 마쳤어요",
      "사업 정산과 분배 결과를 확인했어요",
    ],
  },
  {
    id: "art",
    mark: "🎬",
    heroBg: "#e9e6f6",
    tag: "아트시네마 · 가상의 성장 사례",
    title: "작은 영화가 더 많은 관객을 만나기까지",
    text: "독립영화 제작과 배급, 정산과 분배까지의 과정을 살펴봐요.",
    category: "영화·콘텐츠",
    company: "아트시네마",
    business: "독립영화 제작 및 배급 사업",
    body: "아트시네마는 독립영화의 제작과 배급 과정을 소개하는 가상의 성장 사례입니다. 제작과 상영, 수익 정산 및 분배 결과를 돌아봅니다. 실제 기업의 실적이나 미래 투자 수익을 뜻하지 않습니다.",
    period: "2025-03-01 ~ 2026-08-31",
    paid: "2026-09-20",
    steps: [
      "관객 반응을 살피며 작품을 완성했어요",
      "독립영화관과 온라인 상영으로 배급을 마쳤어요",
      "상영 수익 정산과 분배 결과를 확인했어요",
    ],
  },
];

function StorySheet({
  story,
  onClose,
}: {
  story: (typeof STORIES)[number];
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  const host = document.querySelector(".app-shell");
  if (!host) return null;
  return createPortal(
    <div
      className="story-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-title"
    >
      <div className="story-scroll">
        <div className="story-hero" style={{ background: story.heroBg }}>
          {story.image ? (
            <img src={`${import.meta.env.BASE_URL}${story.image}`} alt="" />
          ) : (
            <span aria-hidden="true">{story.mark}</span>
          )}
          <button
            ref={closeRef}
            className="story-close"
            aria-label="닫기"
            onClick={onClose}
          >
            <Icon name="close" size={22} />
          </button>
        </div>
        <p className="story-caption">성장 이야기 · 분배 완료 사례</p>
        <div className="story-body">
          <span className="story-badge">분배 완료 · 가상 사례</span>
          <small className="story-cat">{story.category}</small>
          <h2 id="story-title">{story.title}</h2>
          <p className="story-co">
            {story.company} · {story.business}
          </p>
          <p className="story-text">{story.body}</p>
          <p className="story-dates">
            사업 기간 {story.period}
            <br />
            분배 완료 {story.paid} · 개인 수령 이력과는 별개예요.
          </p>
          <ol className="story-steps">
            {story.steps.map((t, i) => (
              <li key={t}>
                <i>{i + 1}</i>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <p className="story-note">
            원금과 수익은 보장되지 않아요. 투자는 공개된 계약 조건과 위험을
            확인한 뒤 판단해야 해요.
          </p>
        </div>
      </div>
    </div>,
    host,
  );
}

export default function GrowthStories() {
  const [openId, setOpenId] = useState<string | null>(null);
  const story = STORIES.find((s) => s.id === openId);
  return (
    <section className="growth" aria-labelledby="growth-title">
      <div className="growth-head">
        <h2 id="growth-title">성장 이야기</h2>
        <button onClick={() => setOpenId(STORIES[0].id)}>사례 읽기</button>
      </div>
      <p className="growth-sub">
        새로운 고객과 판로를 만난 사업의 과정을 읽어봐요.
      </p>
      {STORIES.map((s) => (
        <article className="growth-card" key={s.id}>
          <div className="growth-card-body">
            <span className="growth-mark" aria-hidden="true">
              {s.mark}
            </span>
            <div className="growth-copy">
              <small>{s.tag}</small>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <button onClick={() => setOpenId(s.id)}>
                성장 과정 읽기 <Icon name="chevron" size={11} />
              </button>
            </div>
          </div>
        </article>
      ))}
      <p className="growth-note">
        둘러보기의 청약 대상 사업과는 별개의 읽을거리예요. 성장 사례는 투자
        수익을 뜻하지 않아요.
      </p>
      <div className="growth-foot">
        <strong>1ST WON</strong>
        <p>
          가상의 사업 예시와 AI 생성 이미지가 포함되어 있어요.
          <br />
          탐색용 예시는 청약·거래할 수 없어요.
        </p>
        <p>
          관심·구독은 현재 브라우저에 계정별로 저장돼요.
          <br />
          실시간 알림과 다른 기기 동기화는 지원하지 않아요.
        </p>
      </div>
      {story && (
        <StorySheet
          key={story.id}
          story={story}
          onClose={() => setOpenId(null)}
        />
      )}
    </section>
  );
}
