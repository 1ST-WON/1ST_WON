import { formatChangeRate } from "@/shared/lib/money";

export const sectorMarks: Partial<Record<string, string>> = {
  전자부품: "📡",
  에너지설비: "⚡",
  소재제조: "♻️",
  "에너지·인프라": "⚡",
  "에너지·환경": "♨️",
  "소재·제조": "♻️",
  "농업·푸드테크": "🌱",
};

export function QuoteChange({
  value,
  className = "",
}: {
  value: bigint;
  className?: string;
}) {
  const tone = value > BigInt(0) ? "up" : value < BigInt(0) ? "down" : "";
  return (
    <strong className={`${className} ${tone}`.trim()}>
      {formatChangeRate(value)}
    </strong>
  );
}
