import { useState } from "react";
import { Artwork } from "@/shared/components/Artwork";
import { Icon } from "@/shared/components/Icon";
import type { TouchEvent } from "react";
import { Dots, PromoStrip } from "@/shared/components/HubParts";
import InfoSheet from "@/shared/components/InfoSheet";

const categories = [
  ["채권", "bond", "발행자와 만기, 이자 지급 조건을 확인하세요."],
  ["RP", "rp", "약정 기간과 환매 조건을 확인하세요."],
  ["펀드", "fund", "투자 대상, 운용보수와 환매 기간을 확인하세요."],
  ["연금저축", "pension", "연금계좌의 납입·인출 조건과 운용상품을 살펴보세요."],
  [
    "IRP",
    "irp",
    "개인형퇴직연금 계좌에서 선택할 수 있는 운용상품을 살펴보세요.",
  ],
  [
    "CMA",
    "cma",
    "계좌에 보관한 자금의 운용 방식과 이자 지급 조건을 확인하세요.",
  ],
  ["ISA", "isa", "계좌에 담을 수 있는 상품과 만기 조건을 확인하세요."],
  ["예금", "deposit", "가입 기간과 중도해지 시 적용되는 조건을 확인하세요."],
];
const slides = [
  [
    "이번에는 여행상품권이 긁힐지도?\n꽝 없는 위비 스크래치 카드",
    "2026.09.01~2026.11.30",
    "travelCard",
  ],
  [
    "중소기업이 발행한\n투자계약증권 만나보기",
    "발행기업 · 시세 · 공개서류",
    "wallet",
  ],
  ["나에게 딱 맞는\n연금레시피 준비하기", "연금저축과 IRP 살펴보기", "recipe"],
];
const ranked = {
  채권: [
    ["엠지캐피탈404-3", "보통위험", "A · 일반사채 · 1년 7개월", "4.99"],
    ["서울도시철도26-10", "매우낮은위험", "지방채 · 6년 11개월", "4.92"],
    ["서울도시철도26-09", "매우낮은위험", "지방채 · 6년 10개월", "4.92"],
  ],
  펀드: [
    ["국내 주식 인덱스", "높은위험", "주식형 · 국내", "3.48"],
    ["글로벌 혼합형", "보통위험", "혼합형 · 해외", "2.61"],
    ["단기 채권형", "낮은위험", "채권형 · 국내", "1.28"],
  ],
};
const plans = [
  ["유연한 투자로 세금 부담 낮추기", "중개형ISA", "isaPlan", "ISA"],
  ["장기적인 절세 효과 챙기기", "연금저축펀드", "pensionPlan", "연금저축"],
  ["포트폴리오로 운용하기", "IRP 디폴트옵션", "irpPlan", "IRP"],
];

export default function ProductHome({
  navigate,
}: {
  navigate: (page: string) => void;
}) {
  const [slide, setSlide] = useState(0);
  const [type, setType] = useState<keyof typeof ranked>("채권");
  const [sheet, setSheet] = useState<{ title: string; body: string } | null>(
    null,
  );
  const info = (title: string, body: string) => setSheet({ title, body });
  function category(name: string) {
    const item = categories.find((c) => c[0] === name);
    if (item) info(item[0], item[2]);
  }
  const [headline, subtitle, art] = slides[slide];
  const touch = (e: TouchEvent<HTMLButtonElement>) =>
    e.changedTouches[0].clientX;
  const [startX, setStartX] = useState<number | null>(null);
  return (
    <main className="won-hub" aria-label="상품 홈">
      <PromoStrip />
      <section className="hub-top">
        <button
          className={"promo-slide slide-" + slide}
          onTouchStart={(e) => setStartX(touch(e))}
          onTouchEnd={(e) => {
            if (startX !== null && Math.abs(touch(e) - startX) > 40)
              setSlide((slide + (touch(e) < startX ? 1 : 2)) % 3);
            setStartX(null);
          }}
          onClick={() =>
            slide === 1
              ? navigate("issuers")
              : slide === 2
                ? category("연금저축")
                : info(
                    "위비 스크래치 카드",
                    "참고 화면의 이벤트 예시입니다. 행사 기간 2026.09.01~2026.11.30",
                  )
          }
        >
          <span>
            <strong>{headline}</strong>
            <small>{subtitle}</small>
          </span>
          <Artwork name={art} />
        </button>
        <Dots count={3} index={slide} onChange={setSlide} label="상품 배너" />
        <header className="quick-title">
          <h2>금융상품 바로가기</h2>
        </header>
        <div className="quick-grid">
          <button onClick={() => navigate("issuers")}>
            <span className="quick-tile">
              <img
                src={`${import.meta.env.BASE_URL}images/contract-icon.png`}
                alt=""
                aria-hidden="true"
              />
            </span>
            투자계약증권
          </button>
          {categories.map(([name, art]) => (
            <button key={name} onClick={() => category(name)}>
              <Artwork name={art} />
              {name}
            </button>
          ))}
        </div>
      </section>
      <section className="hub-card">
        <div className="hub-heading">
          <h2>수익률 높은 상품</h2>
          <small>예시 수익률</small>
        </div>
        <div className="hub-chips blue">
          {(Object.keys(ranked) as (keyof typeof ranked)[]).map((name) => (
            <button
              key={name}
              aria-pressed={name === type}
              onClick={() => setType(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {ranked[type].map(([name, risk, terms, rate]) => (
          <button
            className="rate-row"
            key={name}
            onClick={() =>
              info(
                name,
                terms +
                  " · " +
                  risk +
                  " · " +
                  (type === "채권" ? "최고 연 " : "최근 3개월 ") +
                  rate +
                  "% (예시)",
              )
            }
          >
            <Artwork name="building" />
            <span>
              <small
                className={risk === "보통위험" ? "risk-medium" : "risk-other"}
              >
                {risk}
              </small>
              <b>{name}</b>
              <small>{terms}</small>
            </span>
            <span className="rate">
              <small>{type === "채권" ? "최고 연" : "3개월"}</small>
              <strong>{rate}%</strong>
              <small>{type === "채권" ? "개인, 세전" : "기간 수익률"}</small>
            </span>
          </button>
        ))}
        <button className="hub-more" onClick={() => category(type)}>
          더 보기 <Icon name="chevron" size={15} />
        </button>
      </section>
      <section className="hub-card">
        <h2>
          안정적인 투자 수익을
          <br />
          원한다면
        </h2>
        <div className="guide-rail">
          {[
            ["채권", "만기와 이자 지급 조건을 살펴봐요", "bondGuide"],
            ["RP", "가입 기간별 약정 이자를 확인해요", "rpGuide"],
            ["예금", "예치 기간과 금리를 비교해요", "deposit"],
          ].map(([name, copy, art]) => (
            <button key={name} onClick={() => category(name)}>
              <small>{name}</small>
              <span>{copy}</span>
              <Artwork name={art} />
            </button>
          ))}
        </div>
      </section>
      <section className="hub-card">
        <h2>
          노후준비와 절세혜택을
          <br />
          챙긴다면
        </h2>
        {plans.map(([title, name, art, target]) => (
          <button
            className="plan-row"
            key={name}
            onClick={() => category(target)}
          >
            <span>
              {title}
              <small>{name}</small>
            </span>
            <Artwork name={art} />
          </button>
        ))}
      </section>
      <button className="recipe-link" onClick={() => category("연금저축")}>
        <span>
          <small>연금저축, 어떻게 채울지 고민될땐</small>
          <strong>
            나에게 딱 맞는
            <br />
            연금레시피 준비하기
          </strong>
        </span>
        <Artwork name="recipe" />
      </button>
      <button
        className="pb-link"
        onClick={() =>
          info(
            "디지털 PB센터",
            "상품 상담은 우리WON MTS의 디지털 PB센터에서 이용할 수 있습니다. 이 화면은 서비스 안내용입니다.",
          )
        }
      >
        <Artwork name="pb" />
        디지털 PB센터 연결하기 <Icon name="chevron" size={17} />
      </button>
      {sheet && (
        <InfoSheet title={sheet.title} close={() => setSheet(null)}>
          <p>{sheet.body}</p>
        </InfoSheet>
      )}
    </main>
  );
}
