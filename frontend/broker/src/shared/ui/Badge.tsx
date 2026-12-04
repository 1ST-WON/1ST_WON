import type { ReactNode } from "react";

const tones = {
  blue: "bg-brand-soft text-brand",
  red: "bg-[#fdecee] text-up",
  amber: "bg-[#fdf1df] text-amber-700",
  slate: "bg-[#eef1f5] text-foreground/75",
} as const;

export type BadgeTone = keyof typeof tones;

export function Badge({
  tone = "blue",
  className = "",
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block rounded-md px-2 py-0.5 text-caption font-bold ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
