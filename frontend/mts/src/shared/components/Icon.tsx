import type { SVGProps } from "react";

export function Icon({
  name,
  size = 24,
  className = "",
  ...props
}: SVGProps<SVGSVGElement> & { name: IconName; size?: number }) {
  const paths = {
    search: (
      <>
        <circle cx="10.7" cy="10.7" r="7.6" />
        <path d="m16.3 16.3 5 5" />
      </>
    ),
    bell: (
      <>
        <path d="M5 17h14l-1.8-3V9a5.2 5.2 0 0 0-10.4 0v5L5 17Z" />
        <path d="M9.5 19a2.6 2.6 0 0 0 5 0" />
      </>
    ),
    chevron: <path d="m9 5 7 7-7 7" />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5.5M12 7.6v.2" />
      </>
    ),
    calendar: (
      <>
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2" />
      </>
    ),
    back: <path d="m15 3-9 9 9 9" />,
    down: <path d="m5 9 7 7 7-7" />,
    candles: (
      <>
        <path d="M7 2v17" stroke="#f13547" />
        <rect
          x="4"
          y="5"
          width="6"
          height="10"
          rx="1"
          fill="#f13547"
          stroke="none"
        />
        <path d="M17 5v17" stroke="#2865ed" />
        <rect
          x="14"
          y="10"
          width="6"
          height="9"
          rx="1"
          fill="#2865ed"
          stroke="none"
        />
      </>
    ),
    close: <path d="m6 6 12 12M18 6 6 18" />,
    home: (
      <path
        fill="currentColor"
        stroke="none"
        d="M2 9.6a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6a2 2 0 0 1 .8 1.6V21a1 1 0 0 1-1 1h-6v-7a3 3 0 0 0-6 0v7H3a1 1 0 0 1-1-1Z"
      />
    ),
    heart: (
      <path
        fill="currentColor"
        stroke="none"
        d="M12 21 3.1 12.6C-3.4 6.3 5.8-2 12 5c6.2-7 15.4 1.3 8.9 7.6Z"
      />
    ),
    chart: (
      <>
        <rect
          x="2"
          y="2"
          width="20"
          height="20"
          rx="3"
          fill="currentColor"
          stroke="none"
        />
        <path d="m6 15 4-4 3 3 5-6" stroke="white" strokeWidth="2" />
      </>
    ),
    receipt: (
      <>
        <path
          d="M4 3h16v20l-3-2-3 2-3-2-3 2-4-2V3Z"
          fill="currentColor"
          stroke="none"
        />
        <rect
          x="1"
          y="1"
          width="22"
          height="5"
          rx="2"
          fill="currentColor"
          stroke="none"
        />
        <path
          d="m7 10 2 6 3-6 3 6 2-6M6 13h12"
          stroke="white"
          strokeWidth="1.4"
        />
      </>
    ),
    product: (
      <>
        <rect
          x="2"
          y="7"
          width="20"
          height="15"
          rx="3"
          fill="currentColor"
          stroke="none"
        />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <path d="M2 14h20" stroke="white" strokeWidth="1.6" />
      </>
    ),
    token: (
      <>
        <circle cx="12" cy="12" r="10.5" fill="currentColor" stroke="none" />
        <path
          d="M7.4 9.6h9.2M7.4 14.4h9.2M12 6.6v10.8"
          stroke="white"
          strokeWidth="1.7"
        />
      </>
    ),
    wallet: (
      <>
        <rect
          x="2"
          y="5"
          width="20"
          height="16"
          rx="3.2"
          fill="currentColor"
          stroke="none"
        />
        <path
          d="M4.5 5.2 16 2.6a1.5 1.5 0 0 1 1.8 1.2L18 5.2"
          fill="currentColor"
          stroke="none"
        />
        <rect
          x="14.4"
          y="10.8"
          width="9"
          height="5.6"
          rx="2.2"
          fill="white"
          stroke="none"
          opacity=".92"
        />
        <circle cx="17.7" cy="13.6" r="1.1" fill="currentColor" stroke="none" />
      </>
    ),
    grid: (
      <>
        {[
          [2, 2],
          [13, 2],
          [2, 13],
          [13, 13],
        ].map(([x, y]) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width="9"
            height="9"
            rx="1.5"
            fill="currentColor"
            stroke="none"
          />
        ))}
      </>
    ),
    dots: (
      <>
        {[4, 12, 20].map((y) => (
          <circle
            key={y}
            cx="12"
            cy={y}
            r="2.5"
            fill="currentColor"
            stroke="none"
          />
        ))}
      </>
    ),
    wifi: (
      <>
        <path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8 16a6 6 0 0 1 8 0" />
        <circle cx="12" cy="20" r="1.2" fill="currentColor" stroke="none" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {paths[name]}
    </svg>
  );
}

export type IconName =
  | "search"
  | "bell"
  | "chevron"
  | "info"
  | "calendar"
  | "back"
  | "down"
  | "candles"
  | "close"
  | "home"
  | "heart"
  | "chart"
  | "receipt"
  | "product"
  | "token"
  | "wallet"
  | "grid"
  | "dots"
  | "wifi";
