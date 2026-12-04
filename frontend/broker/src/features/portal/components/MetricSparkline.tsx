// 그래프는 가로로 늘어나는 상자(폭 100, 높이 46)에 그리고, 마지막 점은 겹쳐 놓은 HTML 점으로 표시한다.
// (선을 늘려도 점이 찌그러지지 않게 하기 위해서다.)
const W = 100;
const H = 46;
const PAD_Y = 5;

/** 최근 값들을 선 그래프로 그린다. 폭은 부모 폭을 따르고 높이는 46px이다. 마지막 점은 지금 값이다. */
export function MetricSparkline({
  values,
  live,
  label,
}: {
  values: number[];
  live: boolean;
  label: string;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const step = W / (values.length - 1);
  const points = values.map((value, index) => {
    const x = index * step;
    // 값이 모두 같으면 가운데 선으로 그린다.
    const y =
      range === 0
        ? H / 2
        : H - PAD_Y - ((value - min) / range) * (H - PAD_Y * 2);
    return [x, y] as const;
  });
  const line = points
    .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .join(" ");
  const [lastX, lastY] = points[points.length - 1];
  const area = `0,${H} ${line} ${W},${H}`;
  const dot = { left: `${(lastX / W) * 100}%`, top: `${(lastY / H) * 100}%` };

  return (
    <div role="img" aria-label={label} className="relative h-[46px] w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full overflow-visible"
      >
        <polygon points={area} className="fill-accent/10" />
        <polyline
          points={line}
          fill="none"
          strokeWidth={1.8}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          className="stroke-accent"
        />
      </svg>
      {live && (
        <span
          style={dot}
          className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/25 motion-safe:animate-ping"
        />
      )}
      <span
        style={dot}
        className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent"
      />
    </div>
  );
}
