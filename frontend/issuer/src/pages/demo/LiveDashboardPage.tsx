import { useState } from "react";
import { Link } from "react-router-dom";
import { LIVE_INFO } from "@/features/demo/pilotData";
import {
  LiveChart,
  type ChartRange,
} from "@/features/home/components/LiveChart";
import { RangeSwitch } from "@/features/home/components/RangeSwitch";
import { currentDemoPrice, DEMO_LIVE } from "@/features/home/demoData";
import { formatChange, formatDiff, group } from "@/features/home/priceFormat";

export default function LiveDashboardPage() {
  const [range, setRange] = useState<ChartRange>("all");
  const current = currentDemoPrice();
  return (
    <>
      <div className="ld-head">
        <div>
          <h1>
            {DEMO_LIVE.name} <em className="ld-state">• 사업 운영 중</em>
          </h1>
          <p>{DEMO_LIVE.description}</p>
        </div>
        <Link className="ld-ghost" to="/live/info">
          사업 정보 보기
        </Link>
      </div>
      <section className="ld-sum">
        <div>
          <span>확정 조달금액</span>
          <b>
            1억<small>원</small>
          </b>
        </div>
        <div>
          <span>총 발행 좌수</span>
          <b>
            {group(DEMO_LIVE.units)}
            <small>좌</small>
          </b>
        </div>
        <div>
          <span>사업기간 · {LIVE_INFO.months}</span>
          <strong>{LIVE_INFO.periodText}</strong>
        </div>
      </section>
      <div className="ld-grid">
        <div className="ld-main">
          <section className="ld-card">
            <div className="ld-card-head">
              <h2>증권 가격</h2>
              <Link className="ld-more" to="/live/charge">
                시장 현황 <i>›</i>
              </Link>
            </div>
            <div className="lh-price">
              <b>{group(current)}</b>
              <small>원</small>
              <span className="down">
                {formatDiff(current)} ({formatChange(current)})
              </span>
            </div>
            <div className="lh-sub">
              <span>최초 발행가격 대비 · {group(DEMO_LIVE.issuePrice)}원</span>
              <RangeSwitch range={range} onChange={setRange} />
            </div>
            <div>
              <LiveChart range={range} withVolume={false} />
            </div>
          </section>
          <section className="ld-care">
            <i className="ld-shield">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path
                  d="M9 12l2.2 2.2L15.5 10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </i>
            <div>
              <b>대표님의 증권, 우리투자증권이 관리하고 있어요</b>
              <small>
                계좌부·분산원장 대사 확인 완료 · {LIVE_INFO.asOfFull}
              </small>
            </div>
            <div className="ld-care-r">
              <em>• 정상 관리 중</em>
              <Link className="ld-more" to="/live/status">
                관리 결과 보기 <i>›</i>
              </Link>
            </div>
          </section>
        </div>
        <aside className="ld-story">
          <h3>
            함께 키워가는
            <br />
            우리의 다음
          </h3>
          <p>
            작은 시작이 모여
            <br />
            하나의 여정이 됩니다.
          </p>
          <img
            src={`${import.meta.env.BASE_URL}img/story-tall.jpg`}
            alt=""
            aria-hidden="true"
          />
          <div className="ld-note n1">
            <small>다음 여정을 향해</small>
            <b>결실과 새로운 시작</b>
          </div>
          <div className="ld-note n2">
            <small>지금 함께하는 단계</small>
            <b>사업을 키워가는 중</b>
          </div>
          <div className="ld-note n3">
            <small>2026.06</small>
            <b>첫 씨앗을 심었어요</b>
          </div>
        </aside>
      </div>
      <section className="ld-next">
        <i className="ld-cal">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect
              x="4"
              y="5"
              width="16"
              height="15"
              rx="3"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M4 10h16M9 3v4M15 3v4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </i>
        <div>
          <h3>다음 금융 업무를 미리 준비하세요</h3>
          <p>
            사업 종료 후 실적 제출이 예정되어 있어요. 매출·비용 증빙자료를
            준비해 주세요.
          </p>
        </div>
        <Link className="ld-next-btn" to="/live/report">
          제출 안내 확인
        </Link>
      </section>
      <p className="ld-fine">
        증권 가격의 변화는 기업의 추가 조달금이나 실제 사업 손익의 변화를
        의미하지 않습니다. 성장 여정은 금융 업무의 진행을 나타내며, 사업
        수익률을 의미하지 않습니다.
      </p>
    </>
  );
}
