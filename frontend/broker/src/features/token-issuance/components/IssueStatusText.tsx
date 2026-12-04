import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { ISSUE_STATUS_LABELS, type IssueStatus } from "../types";

const tones: Record<IssueStatus, StatusTone> = {
  READY: "neutral",
  WAITING_APPROVAL: "caution",
  ISSUING: "progress",
  ISSUED: "done",
  CONFIRMED: "done",
  FAILED: "fail",
  ON_HOLD: "caution",
};

/** 발행 상태 */
export function IssueStatusText({ status }: { status: IssueStatus }) {
  return (
    <StatusText tone={tones[status]}>{ISSUE_STATUS_LABELS[status]}</StatusText>
  );
}
