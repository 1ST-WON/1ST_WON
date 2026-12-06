import { RotatingBanner } from "@/features/home/components/HomeExtras";
import "./hub.css";

export function PromoStrip({ start = 0 }) {
  return <RotatingBanner className="hub-banner" start={start} />;
}
export function Dots({
  count,
  index,
  onChange,
  label,
}: {
  count: number;
  index: number;
  onChange: (index: number) => void;
  label: string;
}) {
  return (
    <div className="hub-dots" role="group" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          aria-label={label + " " + (i + 1)}
          aria-pressed={i === index}
          onClick={() => onChange(i)}
        >
          <i />
        </button>
      ))}
    </div>
  );
}
