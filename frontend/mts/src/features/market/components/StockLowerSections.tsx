import { useState } from "react";
import { Artwork } from "@/shared/components/Artwork";
import { Icon } from "@/shared/components/Icon";
import { Change } from "@/features/home/components/StockList";

// Sample indicator values reproduced from the supplied long screenshot.
const leadingIndicators = [
  { name: "오리온", logo: "indicatorOrion", change: 5.71, lag: 16 },
  { name: "에스엘", logo: "indicatorSl", change: -6.43, lag: 14 },
  { name: "현대모비스", logo: "indicatorMobis", change: -9.19, lag: 11 },
  { name: "현대오토에버", logo: "indicatorAutoever", change: -13.31, lag: 11 },
  { name: "삼성증권", logo: "indicatorSamsung", change: -15.6, lag: 14 },
];

// Sample momentum entries reproduced from the supplied screenshot.
const momentumEntries = [
  { price: "253,500원", when: "12개월 · 41일전(09.16)", change: -14.07 },
  { price: "259,500원", when: "12개월 · 46일전(09.11)", change: -14.06 },
  { price: "269,000원", when: "12개월 · 47일전(09.10)", change: -14.04 },
];

function LowerMore({ onClick }: { onClick: () => void }) {
  return (
    <button className="detail-more" onClick={onClick}>
      더보기 <Icon name="chevron" size={18} />
    </button>
  );
}

export default function StockLowerSections({
  notify,
}: {
  notify: (message: string) => void;
}) {
  const [indicator, setIndicator] = useState("선행");
  const [scan, setScan] = useState("시그널");

  return (
    <>
      <section
        className="detail-section lower-detail-section indicators-section"
        aria-labelledby="indicators-title"
      >
        <h2 id="indicators-title">선행지표</h2>
        <div
          className="indicator-filter"
          role="group"
          aria-label="선행 또는 후행 지표"
        >
          {["선행", "후행"].map((label) => (
            <button
              key={label}
              className={indicator === label ? "selected" : ""}
              aria-pressed={indicator === label}
              onClick={() => setIndicator(label)}
            >
              {label}
            </button>
          ))}
        </div>
        {indicator === "선행" ? (
          <>
            <p className="indicator-note">
              <Artwork name="indicatorRobot" className="indicator-robot" />
              <span>
                <strong>삼성전자</strong>가 따라 움직이고 있어요
              </span>
            </p>
            <ul className="indicator-list">
              {leadingIndicators.map((stock) => (
                <li key={stock.name}>
                  <button
                    className="indicator-stock"
                    onClick={() =>
                      notify(`${stock.name} 상세 화면은 준비 중이에요.`)
                    }
                  >
                    <Artwork name={stock.logo} className="stock-logo" />
                    <span className="indicator-company">
                      <strong>{stock.name}</strong>
                      <span>시차 {stock.lag}일</span>
                    </span>
                    <span className="indicator-performance">
                      <Change value={stock.change} />
                      <span>최근 {stock.lag}일</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="detail-empty indicator-empty">
            표시할 후행지표가 없어요.
          </div>
        )}
        <LowerMore onClick={() => notify("지표 전체 화면은 준비 중이에요.")} />
      </section>

      <section
        className="detail-section lower-detail-section scan-section"
        aria-labelledby="scan-title"
      >
        <h2 id="scan-title">AI SCAN</h2>
        <div className="scan-segmented" role="group" aria-label="AI SCAN 유형">
          {["시그널", "모멘텀"].map((label) => (
            <button
              key={label}
              className={scan === label ? "selected" : ""}
              aria-pressed={scan === label}
              onClick={() => setScan(label)}
            >
              {label}
            </button>
          ))}
        </div>
        {scan === "모멘텀" ? (
          <>
            <p className="indicator-note">
              <Artwork name="indicatorRobot" className="indicator-robot" />
              <span>
                <strong>삼성전자</strong>가 꾸준히 상승하는지 분석했어요
              </span>
            </p>
            <ul className="momentum-list">
              {momentumEntries.map((entry) => (
                <li key={entry.price} className="momentum-row">
                  <span className="momentum-badge">손절</span>
                  <span className="indicator-company">
                    <strong>{entry.price} 진입</strong>
                    <span>{entry.when}</span>
                  </span>
                  <span className="indicator-performance">
                    <Change value={entry.change} />
                    <span>수익률</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="scan-empty-state">
            <Artwork name="scanEmpty" className="scan-empty-art" />
            <p>최근 3개월간 {scan}이 없어요</p>
          </div>
        )}
        <LowerMore
          onClick={() => notify(`AI SCAN ${scan} 상세 화면은 준비 중이에요.`)}
        />
      </section>

      <section
        className="detail-section lower-detail-section dividend-section"
        aria-labelledby="dividend-title"
      >
        <div className="dividend-heading">
          <h2 id="dividend-title">배당정보</h2>
          <span>최근 12개월</span>
        </div>
        <dl className="dividend-values">
          <div>
            <dt>지급횟수</dt>
            <dd>3번</dd>
          </div>
          <div>
            <dt>1주당 배당금</dt>
            <dd>746원</dd>
          </div>
          <div>
            <dt>배당수익률</dt>
            <dd>연 0.36%</dd>
          </div>
        </dl>
        <LowerMore
          onClick={() => notify("배당정보 상세 화면은 준비 중이에요.")}
        />
        <button
          className="order-button"
          onClick={() => notify("주문 화면은 준비 중이에요.")}
        >
          주문하기
        </button>
      </section>
    </>
  );
}
