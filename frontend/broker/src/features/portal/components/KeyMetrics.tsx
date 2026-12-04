import { useEffect, useState } from "react";
import { Card } from "@/shared/ui/Card";
import { formatCount, formatEok } from "@/shared/lib/money";
import { keyMetrics } from "../data";
import { MetricSparkline } from "./MetricSparkline";

// 그래프 점 개수와 갱신 주기. 점 하나가 5초이므로 그래프는 최근 약 2분을 보여 준다.
const POINTS = 24;
const TICK_MS = 5_000;

interface MetricDef {
  key: string;
  label: string;
  /** 기준 값(처음 화면에 보이는 값) */
  base: number;
  /** 전일 같은 시각의 값(시연용). "전일 대비" 증감을 구하는 데 쓴다. */
  yesterday: number;
  /** 한 번 갱신될 때 늘어나는 평균 크기. 0이면 값이 바뀌지 않는다. */
  growth: number;
  format: (value: number) => string;
}

const METRICS: MetricDef[] = [
  {
    key: "products",
    label: "진행 상품 수",
    base: Number(keyMetrics.activeProducts),
    yesterday: 10,
    growth: 0,
    format: (v) => formatCount(String(Math.round(v))),
  },
  {
    key: "amount",
    label: "금일 청약 금액",
    base: Number(keyMetrics.subscriptionAmountWon),
    yesterday: 11_640_000_000,
    growth: 25_000_000,
    format: (v) => formatEok(String(Math.round(v))),
  },
  {
    key: "applicants",
    label: "청약 신청 수",
    base: Number(keyMetrics.subscriptionCount),
    yesterday: 9_125,
    growth: 4,
    format: (v) => formatCount(String(Math.round(v))),
  },
  {
    key: "trades",
    label: "금일 거래 건수",
    base: Number(keyMetrics.tradeCount),
    yesterday: 4_980,
    growth: 3,
    format: (v) => formatCount(String(Math.round(v))),
  },
];

// 서버와 브라우저가 같은 모양으로 그리도록 처음 그래프는 이름으로 정한 고정 난수로 만든다.
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
}

/** 기준 값에서 거꾸로 올라가며 누적 값의 최근 추이를 만든다. */
function initialSeries(metric: MetricDef): number[] {
  if (metric.growth === 0) {
    // 진행 상품 수처럼 가끔만 바뀌는 값은 계단 모양의 최근 변화를 보여 준다.
    return Array.from(
      { length: POINTS },
      (_, i) =>
        metric.base - (i < POINTS / 3 ? 2 : i < (POINTS * 2) / 3 ? 1 : 0),
    );
  }
  const random = seeded(metric.key);
  const values = new Array<number>(POINTS);
  values[POINTS - 1] = metric.base;
  for (let i = POINTS - 2; i >= 0; i -= 1)
    values[i] = values[i + 1] - metric.growth * (0.4 + random() * 1.2);
  return values;
}

/** "전일 대비 +2건" */
function deltaText(metric: MetricDef, value: number): string {
  const diff = Math.round(value - metric.yesterday);
  const sign = diff > 0 ? "+" : diff < 0 ? "−" : "";
  return `전일 대비 ${sign}${metric.format(Math.abs(diff))}`;
}

// "12건" → ["12", "건"], "128.3억" → ["128.3", "억"]
function splitUnit(value: string): [string, string] {
  const match = value.match(/^(.*?)([^\d.,]+)$/);
  return match ? [match[1], match[2]] : [value, ""];
}

export function KeyMetrics() {
  const [series, setSeries] = useState(() => METRICS.map(initialSeries));

  // 5초마다 새 값을 붙이고 가장 오래된 값을 뺀다. 화면이 보이지 않을 때는 멈춘다.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setSeries((current) =>
        current.map((values, index) => {
          const { growth } = METRICS[index];
          if (growth === 0) return values;
          return [
            ...values.slice(1),
            values[values.length - 1] + growth * (0.4 + Math.random() * 1.2),
          ];
        }),
      );
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <Card className="flex flex-col">
      <h2 className="sr-only">주요 지표 (금일 기준, 실시간)</h2>
      <dl className="grid flex-1 grid-cols-2 gap-y-5 md:grid-cols-4 md:divide-x md:divide-line">
        {METRICS.map((metric, index) => {
          const values = series[index];
          const [number, unit] = splitUnit(
            metric.format(values[values.length - 1]),
          );
          return (
            <div
              key={metric.key}
              className="@container flex h-full items-center gap-3 px-5"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <dt className="text-caption leading-none text-muted">
                  {metric.label}
                </dt>
                <dd className="whitespace-nowrap font-bold leading-none tabular-nums">
                  <span className="text-[26px] leading-none">{number}</span>
                  <span className="ml-0.5 text-caption text-muted">{unit}</span>
                </dd>
                <dd className="whitespace-nowrap text-caption font-medium leading-none text-accent">
                  {deltaText(metric, values[values.length - 1])}
                </dd>
              </div>
              {/* 그래프는 칸 폭의 약 42%. 칸이 너무 좁으면 숨긴다. */}
              <div className="hidden w-[42%] shrink-0 @min-[200px]:block">
                <MetricSparkline
                  values={values}
                  live={metric.growth > 0}
                  label={`${metric.label} 최근 추이`}
                />
              </div>
            </div>
          );
        })}
      </dl>
    </Card>
  );
}
