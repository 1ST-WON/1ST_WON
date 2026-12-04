const kstDateTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const kstDate = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function partsOf(formatter: Intl.DateTimeFormat, iso: string) {
  const parts = formatter.formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return { get };
}

export function formatKstDateTime(iso: string): string {
  const { get } = partsOf(kstDateTime, iso);
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

export function formatKstDate(iso: string): string {
  const { get } = partsOf(kstDate, iso);
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function kstDateKey(iso: string): string {
  return formatKstDate(iso);
}

const KST_OFFSET = "+09:00";
const LOCAL_INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** datetime-local 입력값("2026-12-01T09:00")을 한국 시간으로 보고 UTC ISO 문자열로 바꾼다. */
export function kstLocalInputToIso(value: string): string | null {
  if (!LOCAL_INPUT_PATTERN.test(value)) return null;
  const date = new Date(`${value}:00${KST_OFFSET}`);
  return Number.isNaN(date.getTime())
    ? null
    : date.toISOString().replace(".000Z", "Z");
}

/** UTC ISO 문자열을 datetime-local 입력값(한국 시간)으로 바꾼다. */
export function isoToKstLocalInput(iso: string): string {
  return formatKstDateTime(iso).replace(" ", "T");
}

/** 두 시각 사이 남은 시간을 "3일 4시간" 형태로 표시한다. */
export function formatRemaining(fromIso: string, toIso: string): string {
  const minutes = Math.max(
    0,
    Math.floor(
      (new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60_000,
    ),
  );
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days > 0) return `${days}일 ${hours}시간`;
  if (hours > 0) return `${hours}시간 ${rest}분`;
  return `${rest}분`;
}
