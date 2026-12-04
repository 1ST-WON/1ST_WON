import type { ReactNode } from "react";

/**
 * 상태 표시의 단일 규칙. 모든 화면의 상태는 색 점 + 굵은 글자로 보여 주고, 점의 색은 아래 의미로만 쓴다.
 *
 * - neutral  대기·준비·예정·종료·취소·마감 (회색)
 * - progress 진행 중·검토 중·처리 중·접수 (파랑)
 * - caution  부분 완료·보완 필요 (노랑)
 * - interim  온체인 확정처럼 최종 완료 전의 중간 확정 (청록)
 * - done     완료·승인·확정·성립·정상 (초록)
 * - fail     실패·반려·보류·제한·불일치 (빨강, 글자도 빨강)
 */
export type StatusTone =
  "neutral" | "progress" | "caution" | "interim" | "done" | "fail";

const DOT: Record<StatusTone, string> = {
  neutral: "bg-[#8a94a6]",
  progress: "bg-[#2482c5]",
  caution: "bg-[#e0a526]",
  interim: "bg-[#0d9488]",
  done: "bg-emerald-500",
  fail: "bg-up",
};

export function StatusText({
  tone,
  children,
  size = "md",
}: {
  tone: StatusTone;
  children: ReactNode;
  /** lg: 상세 화면 제목 옆처럼 크게 보여 줄 때 */
  size?: "md" | "lg";
}) {
  const large = size === "lg";
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap font-bold ${
        large ? "gap-2 text-body" : "gap-1.5 text-small"
      } ${tone === "fail" ? "text-up" : "text-foreground"}`}
    >
      <span
        aria-hidden="true"
        className={`rounded-full ${large ? "h-2.5 w-2.5" : "h-2 w-2"} ${DOT[tone]}`}
      />
      {children}
    </span>
  );
}
