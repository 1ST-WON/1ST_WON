import { useState, useTransition } from "react";
import { DownloadIcon } from "@/shared/ui/icons";
import { receiveApplicationAction } from "../actions";

/** 페이지 제목 오른쪽 버튼. 심사 접수는 선택한 신청 건이 "심사 접수" 상태일 때만 누를 수 있다. */
export function ReviewHeaderActions({
  applicationId,
  canReceive,
  receiveDisabledReason,
}: {
  applicationId?: string;
  canReceive: boolean;
  receiveDisabledReason: string;
}) {
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function receive() {
    if (!applicationId) return;
    setMessage(null);
    startTransition(async () => {
      const result = await receiveApplicationAction(applicationId);
      setMessage(
        result.ok
          ? {
              tone: "success",
              text: "심사 접수했습니다. 검토를 시작할 수 있습니다.",
            }
          : { tone: "error", text: result.message },
      );
    });
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled
        title="시연 데이터라 내려받을 파일이 없습니다."
        className="flex h-11 items-center gap-2 rounded-lg border border-line bg-white px-5 text-body font-bold text-foreground/85 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <DownloadIcon className="h-4 w-4" />
        심사 기준서
      </button>
      <button
        type="button"
        disabled={!canReceive || pending}
        title={canReceive ? undefined : receiveDisabledReason}
        onClick={receive}
        className="h-11 rounded-lg bg-navy px-6 text-body font-bold text-white shadow-[0_4px_12px_rgb(18_63_109/0.25)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {pending ? "처리 중…" : "심사 접수"}
      </button>
      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`fixed bottom-6 right-6 z-50 rounded-xl px-5 py-3 text-small font-medium shadow-lift ${
            message.tone === "error" ? "bg-up text-white" : "bg-navy text-white"
          }`}
        >
          {message.text}
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="ml-3 text-white/70 underline"
          >
            닫기
          </button>
        </p>
      )}
    </div>
  );
}
