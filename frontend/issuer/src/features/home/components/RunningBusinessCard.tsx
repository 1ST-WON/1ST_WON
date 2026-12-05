import { useState } from "react";
import { Link } from "react-router-dom";
import { DEMO_LIVE } from "../demoData";
import { LiveChart, type ChartRange } from "./LiveChart";
import { RangeSwitch } from "./RangeSwitch";

export function RunningBusinessCard() {
  const [range, setRange] = useState<ChartRange>("all");
  return (
    <section className="db-card db-main">
      <div className="db-title">
        <h2>
          <Link to="/live/home">{DEMO_LIVE.name}</Link>
        </h2>
        <em className="db-chip live">사업 운영 중</em>
      </div>
      <p className="db-desc">{DEMO_LIVE.description}</p>
      <div className="db-chart-head">
        <h3>거래 현황</h3>
        <RangeSwitch range={range} onChange={setRange} />
      </div>
      <div>
        <LiveChart range={range} />
      </div>
      <div className="db-legend">
        <span>
          <i className="up"></i>가격 상승 거래
        </span>
        <span>
          <i className="dn"></i>가격 하락 거래
        </span>
      </div>
    </section>
  );
}
