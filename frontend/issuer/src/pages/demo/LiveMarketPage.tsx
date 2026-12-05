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

export default function LiveMarketPage() {
  const [range, setRange] = useState<ChartRange>("all");
  const current = currentDemoPrice();
  const info: [label: string, value: string, tone?: string][] = [
    ["증권명", DEMO_LIVE.name],
    ["최초 발행가격", `${group(DEMO_LIVE.issuePrice)}원`],
    ["최근 체결가격", `${group(current)}원`],
    ["발행가 대비 등락률", formatChange(current), "blue"],
    ["총 발행 좌수", `${group(DEMO_LIVE.units)}좌`],
    ["최근 체결일시", LIVE_INFO.lastTradedAt],
    ["데이터 기준시점", LIVE_INFO.asOfFull],
    ["권리자 집계", "API 제공 범위 확인 중"],
  ];
  return (
    <>
      <div className="lh-top">
        <div className="gp-crumb">
          <Link to="/">성장</Link>
          <i>›</i>
          <Link to="/live/home">{DEMO_LIVE.name}</Link>
          <i>›</i>
          <span>시장 현황</span>
        </div>
      </div>
      <h1 className="lh-title">시장의 반응을 한눈에</h1>
      <p className="hs-sub">
        발행한 증권의 실제 체결가격과 허용된 거래 집계를 확인하세요.
      </p>
      <div className="hs-grid">
        <section className="hs-card lh-chart">
          <div className="lh-head">
            <h2>증권 가격 및 거래량</h2>
            <span className="lh-basis">• 최근 체결 기준</span>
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
            <LiveChart range={range} />
          </div>
        </section>
        <section className="hs-card">
          <h2>발행 및 거래 정보</h2>
          <ul>
            {info.map(([label, value, tone]) => (
              <li key={label}>
                <span>{label}</span>
                <b className={tone ?? ""}>{value}</b>
              </li>
            ))}
          </ul>
          <p className="lh-note">
            발행인을 위한 집계 정보입니다. 개별 권리자와 거래 상대방의 정보는
            제공하지 않습니다.
          </p>
        </section>
      </div>
    </>
  );
}
