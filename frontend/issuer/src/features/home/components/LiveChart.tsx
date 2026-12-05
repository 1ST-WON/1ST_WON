import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatQuantity } from "@/shared/lib/money";
import { buildDemoTrades, DAY_MS, DEMO_LIVE } from "../demoData";
import { formatChange, group } from "../priceFormat";

export type ChartRange = "1m" | "3m" | "all";

export const CHART_RANGES: { key: ChartRange; label: string }[] = [
  { key: "1m", label: "1개월" },
  { key: "3m", label: "3개월" },
  { key: "all", label: "전체" },
];

const RANGE_CONFIG: Record<
  ChartRange,
  { days: number; bucketDays: number; unit: string; ticks: number }
> = {
  "1m": { days: 30, bucketDays: 1, unit: "일별", ticks: 5 },
  "3m": { days: 90, bucketDays: 7, unit: "주별", ticks: 4 },
  all: { days: 182, bucketDays: 14, unit: "2주별", ticks: 4 },
};

const VOLUME_CHART = { width: 780, height: 352 };
const PRICE_ONLY_CHART = { width: 1080, height: 262 };
const LEFT = 10;
const RIGHT = 66;
const TOP = 18;
const PRICE_BOTTOM = 222;
const VOLUME_TOP = 286;
const VOLUME_BOTTOM = 342;
const PRICE_MAX = BigInt(10200);
const PRICE_MIN = BigInt(9600);
const PRICE_GRID = [10200, 10000, 9800, 9600].map(BigInt);
const BAR_MIN_HEIGHT = 3;
const ZERO = BigInt(0);

// 화면 좌표를 구하는 비율에서만 Number를 쓴다. 금액·수량 표시는 모두 bigint로 한다.
const ratio = (numerator: bigint, denominator: bigint) =>
  Number(numerator) / Number(denominator);

const monthDay = (t: number) => {
  const date = new Date(t);
  return `${String(date.getUTCMonth() + 1).padStart(2, "0")}.${String(date.getUTCDate()).padStart(2, "0")}`;
};

function maxOf(values: bigint[]) {
  return values.reduce((max, v) => (v > max ? v : max), BigInt(1));
}

function volumeAxisMax(max: bigint) {
  const step = BigInt(max > BigInt(400) ? 100 : max > BigInt(160) ? 50 : 20);
  return ((max + step - BigInt(1)) / step) * step;
}

type LiveChartProps = { range: ChartRange; withVolume?: boolean };

export function LiveChart({ range, withVolume = true }: LiveChartProps) {
  const { width: W, height: H } = withVolume ? VOLUME_CHART : PRICE_ONLY_CHART;
  const config = RANGE_CONFIG[range];
  const trades = useMemo(() => buildDemoTrades(), []);
  const [hover, setHover] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  const chart = useMemo(() => {
    const endT = DEMO_LIVE.endAt;
    const startT = endT - config.days * DAY_MS;
    const span = endT - startT;
    const x = (t: number) => LEFT + ((t - startT) / span) * (W - LEFT - RIGHT);
    const y = (price: bigint) =>
      TOP +
      ratio(PRICE_MAX - price, PRICE_MAX - PRICE_MIN) * (PRICE_BOTTOM - TOP);
    const current = trades[trades.length - 1].price;
    const before = trades.filter((q) => q.t < startT).at(-1);
    const points = trades.filter((q) => q.t >= startT && q.t <= endT);
    const startPrice = before ? before.price : points[0].price;

    let line = `M${x(startT)},${y(startPrice)}`;
    for (const q of points) line += ` H${x(q.t)} V${y(q.price)}`;
    line += ` H${x(endT)}`;
    const area = `${line} V${PRICE_BOTTOM} H${x(startT)} Z`;

    const bucketMs = config.bucketDays * DAY_MS;
    const bucketCount = Math.ceil((span + 1) / bucketMs);
    const bucketOf = (t: number) =>
      Math.min(
        bucketCount - 1,
        Math.max(0, Math.floor((t - startT) / bucketMs)),
      );
    const sums: bigint[] = Array.from({ length: bucketCount }, () => ZERO);
    for (const q of points) sums[bucketOf(q.t)] += q.volume;
    const axisMax = volumeAxisMax(maxOf(sums));
    const barWidth = Math.max(
      7,
      Math.min(24, ((W - LEFT - RIGHT) / bucketCount) * 0.62),
    );
    const direction = (bucket: number) => {
      const inBucket = points.filter((q) => bucketOf(q.t) === bucket);
      const last = inBucket.at(-1);
      if (!last) return "";
      const index = points.indexOf(last);
      const prev = index > 0 ? points[index - 1].price : startPrice;
      return last.price > prev ? "up" : last.price < prev ? "dn" : "";
    };
    const totalVolume = points.reduce((sum, q) => sum + q.volume, ZERO);
    const tradeCount = (() => {
      const scaled =
        (DEMO_LIVE.tradeCount * totalVolume * BigInt(2) +
          DEMO_LIVE.tradedQuantity) /
        (DEMO_LIVE.tradedQuantity * BigInt(2));
      return scaled > BigInt(1) ? scaled : BigInt(1);
    })();

    return {
      startT,
      endT,
      span,
      x,
      y,
      current,
      points,
      line,
      area,
      sums,
      axisMax,
      barWidth,
      bucketMs,
      bucketOf,
      direction,
      totalVolume,
      tradeCount,
    };
  }, [config, trades, W]);

  const hovered = hover === null ? undefined : chart.points[hover];

  useLayoutEffect(() => {
    const tip = tipRef.current;
    const wrap = wrapRef.current;
    if (!tip || !wrap || hover === null || !hovered) return;
    const rect = wrap.getBoundingClientRect();
    const px = (chart.x(hovered.t) / W) * rect.width;
    const py = (chart.y(hovered.price) / H) * rect.height;
    tip.style.left = `${Math.min(Math.max(px - tip.offsetWidth / 2, 4), rect.width - tip.offsetWidth - 4)}px`;
    tip.style.top = `${Math.max(py - tip.offsetHeight - 16, 0)}px`;
  }, [hover, hovered, chart, W, H]);

  const onMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const vx = ((event.clientX - rect.left) / rect.width) * W;
    let best = 0;
    chart.points.forEach((q, i) => {
      if (
        Math.abs(chart.x(q.t) - vx) <
        Math.abs(chart.x(chart.points[best].t) - vx)
      ) {
        best = i;
      }
    });
    setHover(best);
  };

  const cx = chart.x(chart.endT);
  const cy = chart.y(chart.current);
  const hoveredBucket = hovered ? chart.bucketOf(hovered.t) : -1;
  const ticks = Array.from({ length: config.ticks }, (_, k) => {
    const t = chart.startT + (chart.span * k) / (config.ticks - 1);
    const anchor =
      k === 0 ? "start" : k === config.ticks - 1 ? "end" : "middle";
    return { t, anchor };
  });

  return (
    <>
      <div
        className="lc-wrap"
        ref={wrapRef}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="lc-svg"
          role="img"
          aria-label="증권 체결가격과 거래량 추이"
        >
          <defs>
            <linearGradient id="lcArea" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#2b7cc2" stopOpacity=".22" />
              <stop offset=".7" stopColor="#2b7cc2" stopOpacity=".05" />
              <stop offset="1" stopColor="#2b7cc2" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="lcLine" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#5aa9e6" />
              <stop offset="1" stopColor="#1f6fb5" />
            </linearGradient>
            <linearGradient id="lcBar" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#8ebfea" />
              <stop offset="1" stopColor="#cfe2f5" />
            </linearGradient>
            <linearGradient id="lcBarUp" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#ee6f77" />
              <stop offset="1" stopColor="#f8cdd0" />
            </linearGradient>
            <linearGradient id="lcBarOn" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#2b7cc2" />
              <stop offset="1" stopColor="#6aaee8" />
            </linearGradient>
            <filter id="lcGlow" x="-10%" y="-30%" width="120%" height="160%">
              <feDropShadow
                dx="0"
                dy="3"
                stdDeviation="3"
                floodColor="#2b7cc2"
                floodOpacity=".28"
              />
            </filter>
          </defs>

          {PRICE_GRID.map((price) => (
            <g key={String(price)}>
              <line
                x1={LEFT}
                x2={W - RIGHT}
                y1={chart.y(price)}
                y2={chart.y(price)}
                className={`lc-grid ${price === DEMO_LIVE.issuePrice ? "base" : ""}`}
              />
              {price !== chart.current && (
                <text
                  x={W - RIGHT + 12}
                  y={chart.y(price) + 4}
                  className="lc-ax"
                >
                  {group(price)}
                </text>
              )}
            </g>
          ))}
          <text
            x={LEFT + 2}
            y={chart.y(DEMO_LIVE.issuePrice) - 7}
            className="lc-base-tx"
          >
            발행가 {group(DEMO_LIVE.issuePrice)}
          </text>
          <path d={chart.area} fill="url(#lcArea)" className="lc-area" />
          <path
            d={chart.line}
            className="lc-line"
            pathLength={1}
            filter="url(#lcGlow)"
          />
          {chart.points.map(
            (q) =>
              q.t !== chart.endT && (
                <circle
                  key={q.t}
                  cx={chart.x(q.t)}
                  cy={chart.y(q.price)}
                  r="2.6"
                  className="lc-pt"
                />
              ),
          )}
          {hovered && (
            <>
              <line
                className="lc-cross"
                x1={chart.x(hovered.t)}
                x2={chart.x(hovered.t)}
                y1={TOP}
                y2={withVolume ? VOLUME_BOTTOM : PRICE_BOTTOM}
              />
              <circle
                className="lc-hdot"
                r="5.5"
                cx={chart.x(hovered.t)}
                cy={chart.y(hovered.price)}
              />
            </>
          )}
          <circle cx={cx} cy={cy} r="9" className="lc-pulse" />
          <circle cx={cx} cy={cy} r="5" className="lc-dot" />
          <g className="lc-pill">
            <rect
              x={W - RIGHT + 6}
              y={cy - 11}
              width="58"
              height="22"
              rx="11"
            />
            <text x={W - RIGHT + 35} y={cy + 4} textAnchor="middle">
              {group(chart.current)}
            </text>
          </g>
          {ticks.map(({ t, anchor }) => (
            <text
              key={t}
              x={chart.x(t)}
              y={PRICE_BOTTOM + 22}
              textAnchor={anchor as "start" | "middle" | "end"}
              className="lc-ax"
            >
              {monthDay(t)}
            </text>
          ))}

          {withVolume && (
            <>
              <text x={LEFT} y={VOLUME_TOP - 14} className="lc-vt">
                거래량 <tspan className="lc-vu">{config.unit}</tspan>
              </text>
              <text
                x={W - RIGHT + 64}
                y={VOLUME_TOP - 14}
                textAnchor="end"
                className="lc-ax"
              >
                단위: 좌
              </text>
              <line
                x1={LEFT}
                x2={W - RIGHT}
                y1={VOLUME_BOTTOM}
                y2={VOLUME_BOTTOM}
                className="lc-grid"
              />
              <text x={W - RIGHT + 12} y={VOLUME_TOP + 4} className="lc-ax">
                {String(chart.axisMax)}
              </text>
              <text x={W - RIGHT + 12} y={VOLUME_BOTTOM + 4} className="lc-ax">
                0
              </text>
              {chart.sums.map((sum, bucket) => {
                if (sum === ZERO) return null;
                const height = Math.max(
                  BAR_MIN_HEIGHT,
                  ratio(sum, chart.axisMax) * (VOLUME_BOTTOM - VOLUME_TOP),
                );
                const center = chart.x(
                  chart.startT + (bucket + 0.5) * chart.bucketMs,
                );
                const half = chart.barWidth / 2;
                const left = Math.min(
                  Math.max(center, LEFT + half),
                  W - RIGHT - half,
                );
                return (
                  <rect
                    key={bucket}
                    x={left - half}
                    y={VOLUME_BOTTOM - height}
                    width={chart.barWidth}
                    height={height}
                    rx="3.5"
                    className={`lc-bar ${chart.direction(bucket)} ${bucket === hoveredBucket ? "on" : ""}`}
                  />
                );
              })}
            </>
          )}
        </svg>
        {hovered && (
          <div
            className="lc-tip"
            role="status"
            ref={tipRef}
            style={{ display: "flex" }}
          >
            <b>2026.{monthDay(hovered.t)}</b>
            <span>
              체결가격<strong>{group(hovered.price)}원</strong>
            </span>
            <span>
              발행가 대비
              <strong
                className={hovered.price >= DEMO_LIVE.issuePrice ? "up" : "dn"}
              >
                {formatChange(hovered.price)}
              </strong>
            </span>
            <span>
              거래량<strong>{group(hovered.volume)}좌</strong>
            </span>
          </div>
        )}
      </div>
      <div className="lc-foot">
        <span>
          거래량 <b>{formatQuantity(String(chart.totalVolume))}</b>
        </span>
        <span>
          거래 건수 <b>{String(chart.tradeCount)}건</b>
        </span>
        <span>
          기준 <b>{DEMO_LIVE.asOf}</b>
        </span>
      </div>
    </>
  );
}
