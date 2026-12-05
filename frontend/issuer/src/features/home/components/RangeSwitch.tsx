import { CHART_RANGES, type ChartRange } from "./LiveChart";

type RangeSwitchProps = {
  range: ChartRange;
  onChange: (range: ChartRange) => void;
};

export function RangeSwitch({ range, onChange }: RangeSwitchProps) {
  return (
    <span className="lh-range" role="group" aria-label="기간">
      {CHART_RANGES.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          className={key === range ? "on" : ""}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </span>
  );
}
