import { StatusText, type StatusTone } from "@/shared/ui/StatusText";

const TONES: Record<string, StatusTone> = {
  "작성 중": "neutral",
  "보완 필요": "caution",
  "제출 완료": "done",
  "심사 중": "progress",
  "심사 완료": "done",
  "효력 대기": "neutral",
  "효력 발생": "done",
  "효력 종료": "neutral",
};

/** 색 점과 글자. 값이 "-"이면 점 없이 "-"만 보여 준다. */
export function FilingStatusText({ label }: { label: string }) {
  if (label === "-") return <span className="text-muted">-</span>;
  return <StatusText tone={TONES[label] ?? "neutral"}>{label}</StatusText>;
}
