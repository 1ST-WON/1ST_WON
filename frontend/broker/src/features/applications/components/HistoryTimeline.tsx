import { formatKstDateTime } from "@/shared/lib/datetime";
import { Card } from "@/shared/ui/Card";
import type { HistoryEntry } from "../types";

const dotColor = (action: string) => {
  if (action === "승인") return "bg-emerald-500";
  if (action === "반려") return "bg-up";
  if (action.includes("보완")) return "bg-[#5b3cc4]";
  if (action.includes("열람")) return "bg-[#b8c2d3]";
  return "bg-accent";
};

export function HistoryTimeline({ history }: { history: HistoryEntry[] }) {
  const entries = [...history].reverse();
  return (
    <Card
      title="처리 이력"
      action={
        <span className="text-caption text-muted">수정·삭제할 수 없습니다</span>
      }
    >
      <ol className="relative flex flex-col gap-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
        {entries.map((entry, index) => (
          <li key={`${entry.at}-${index}`} className="relative flex gap-3 pl-6">
            <span
              aria-hidden="true"
              className={`absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full ring-4 ring-white ${dotColor(entry.action)}`}
            />
            <div className="min-w-0">
              <p className="text-body">
                <span className="font-bold">{entry.action}</span>
                <span className="text-muted"> · {entry.actor}</span>
              </p>
              {entry.note && (
                <p className="mt-0.5 text-small text-foreground/80">
                  {entry.note}
                </p>
              )}
              <time className="mt-0.5 block text-caption tabular-nums text-muted">
                {formatKstDateTime(entry.at)}
              </time>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
