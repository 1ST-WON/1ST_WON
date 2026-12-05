import type { ReactNode } from "react";

export type SideIconName =
  | "home"
  | "trend"
  | "doc"
  | "chart"
  | "shield"
  | "coin"
  | "swap"
  | "leaf"
  | "lock";

const ICONS: Record<SideIconName, ReactNode> = {
  home: (
    <>
      <path d="M4 11.2L12 4l8 7.2" />
      <path d="M6 10v9.5h4.5v-5.5h3v5.5H18V10" />
    </>
  ),
  trend: (
    <>
      <path d="M4 4v16h16" />
      <path d="M7.5 15l3.5-4 3 2.5 4.5-6" />
      <path d="M15.5 7.5H18.5V10.5" />
    </>
  ),
  doc: (
    <>
      <path d="M7 3.5h7.2L19 8.3V20a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5z" />
      <path d="M14 3.7V8.5h4.8" />
      <path d="M9.5 13h5M9.5 16.5h5" />
    </>
  ),
  chart: (
    <>
      <path d="M4 4v16h16" />
      <path d="M8 16v-4M12 16V8M16 16v-6" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5l7 2.8v5.4c0 4.3-2.9 7.6-7 9.3-4.1-1.7-7-5-7-9.3V6.3l7-2.8z" />
      <path d="M9 12.2l2.2 2.2 4-4.4" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 9l3.5 4 3.5-4M8.5 13.2h7M12 13v3.5M8.5 11.2h7" />
    </>
  ),
  swap: (
    <>
      <path d="M5 8.5h13.5M15 5l3.5 3.5L15 12" />
      <path d="M19 15.5H5.5M9 12l-3.5 3.5L9 19" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="1.5" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      <path d="M12 14.5v2" />
    </>
  ),
  leaf: (
    <>
      <path d="M5 19c0-7.5 4.5-13 14-14 0 9.5-5.5 14-13 14" />
      <path d="M5 19c2-4 5-7 9-9" />
    </>
  ),
};

export function SideIcon({ name }: { name: SideIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name]}
    </svg>
  );
}
