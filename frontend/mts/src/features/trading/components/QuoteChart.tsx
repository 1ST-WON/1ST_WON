import type { KeyboardEvent, PointerEvent } from "react";
import { formatWon, rangePosition } from "@/shared/lib/money";
import { periods } from "../mocks/productQuotes";
import type { Period, PricePoint, ProductDetail } from "../mocks/productQuotes";
import { useState } from "react";

const stamp = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});
function axisLabel(time: number, intraday: boolean) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    ...(intraday && { hour: "2-digit", minute: "2-digit", hour12: false }),
  }).format(time);
}

function PricePlot({
  points,
  period,
  name,
}: {
  points: PricePoint[];
  period: Period;
  name: string;
}) {
  const [cursorTime, setCursorTime] = useState<number | null>(null);
  const start = points[0].time;
  const end = points[points.length - 1].time;
  const prices = points.map((point) => point.price);
  const low = prices.reduce((left, right) => (left < right ? left : right));
  const high = prices.reduce((left, right) => (left > right ? left : right));
  const x = (time: number) => 4 + (312 * (time - start)) / (end - start || 1);
  const y = (price: bigint) => rangePosition(price, high, low);
  const line = points.map((p) => x(p.time) + "," + y(p.price)).join(" ");
  const nearest = (time: number) =>
    points.reduce(
      (index, p, i) =>
        Math.abs(p.time - time) < Math.abs(points[index].time - time)
          ? i
          : index,
      0,
    );
  const currentIndex =
    cursorTime === null ? points.length - 1 : nearest(cursorTime);
  const active = cursorTime === null ? null : points[currentIndex];

  function pointAt(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(
      0,
      Math.min(1, (((event.clientX - rect.left) / rect.width) * 320 - 4) / 312),
    );
    setCursorTime(points[nearest(start + ratio * (end - start))].time);
  }
  function move(event: KeyboardEvent<HTMLDivElement>) {
    const destinations: Partial<Record<string, number>> = {
      ArrowLeft: Math.max(0, currentIndex - 1),
      ArrowRight: Math.min(points.length - 1, currentIndex + 1),
      Home: 0,
      End: points.length - 1,
    };
    const destination = destinations[event.key];
    if (destination !== undefined) {
      event.preventDefault();
      setCursorTime(points[destination].time);
    }
  }
  return (
    <>
      <div className="plot-range">
        <span>
          최고 <b>{formatWon(high)}</b>
        </span>
        <span>
          최저 <b>{formatWon(low)}</b>
        </span>
      </div>
      <div
        className="interactive-plot"
        role="slider"
        tabIndex={0}
        aria-label={name + " 가격 탐색"}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={currentIndex + 1}
        aria-valuetext={
          stamp.format(points[currentIndex].time) +
          " " +
          formatWon(points[currentIndex].price)
        }
        onPointerDown={pointAt}
        onPointerMove={pointAt}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setCursorTime(null);
        }}
        onFocus={() => setCursorTime((t) => t ?? end)}
        onBlur={() => setCursorTime(null)}
        onKeyDown={move}
      >
        <svg viewBox="0 0 320 145" aria-hidden="true">
          <defs>
            <linearGradient id="price-fill" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#6583ed" stopOpacity=".2" />
              <stop offset="1" stopColor="#6583ed" stopOpacity=".02" />
            </linearGradient>
          </defs>
          <path
            d="M4 26H316 M4 76H316 M4 127H316"
            fill="none"
            stroke="#e3e8ef"
            strokeDasharray="2 4"
          />
          <polygon
            points={"4,145 " + line + " 316,145"}
            fill="url(#price-fill)"
          />
          <polyline
            points={line}
            fill="none"
            stroke="#4569d9"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {active && (
            <g>
              <path
                d={"M" + x(active.time) + " 0V145"}
                stroke="#7889ad"
                strokeDasharray="3 3"
              />
              <circle
                cx={x(active.time)}
                cy={y(active.price)}
                r="3.6"
                fill="#3459cd"
                stroke="white"
                strokeWidth="1.5"
              />
            </g>
          )}
        </svg>
        {active && (
          <output
            className="price-tooltip"
            style={{
              left: (x(active.time) / 320) * 100 + "%",
              transform: "translateX(-" + (x(active.time) / 320) * 100 + "%)",
            }}
          >
            <small>{stamp.format(active.time)}</small>
            <strong>{formatWon(active.price)}</strong>
          </output>
        )}
      </div>
      <div className="chart-scale">
        <span>{axisLabel(start, period === "1일")}</span>
        <span>{axisLabel(end, period === "1일")}</span>
      </div>
    </>
  );
}

export default function QuoteChart({
  product,
  period,
  onPeriod,
}: {
  product: Pick<ProductDetail, "name" | "points">;
  period: Period;
  onPeriod: (period: Period) => void;
}) {
  return (
    <section className="issue-chart" aria-label="상품 가격 차트">
      {product.points.length > 1 ? (
        <PricePlot
          key={period}
          points={product.points}
          period={period}
          name={product.name}
        />
      ) : (
        <p className="issue-empty">{"이 기간의 차트 데이터가 부족합니다."}</p>
      )}
      <div className="issue-periods" aria-label="차트 기간">
        {periods.map((p) => (
          <button
            key={p}
            aria-pressed={p === period}
            onClick={() => onPeriod(p)}
          >
            {p}
          </button>
        ))}
      </div>
    </section>
  );
}
