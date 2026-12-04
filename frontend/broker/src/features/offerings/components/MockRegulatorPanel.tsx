import { useState, useTransition } from "react";
import { Card } from "@/shared/ui/Card";
import { FormMessage } from "@/shared/ui/form";
import { mockFilingResponseAction } from "../actions";
import type { FilingStatus } from "../types";

/** 금융위원회 연동 전 시연용 모의 응답. 실제 연동 시 이 패널은 없앤다. */
export function MockRegulatorPanel({
  applicationId,
  status,
}: {
  applicationId: string;
  status: FilingStatus;
}) {
  const [correcting, setCorrecting] = useState(false);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function respond(
    response: "ACCEPT" | "REQUEST_CORRECTION" | "MAKE_EFFECTIVE",
  ) {
    setMessage(null);
    startTransition(async () => {
      const result = await mockFilingResponseAction(
        applicationId,
        response,
        reason,
      );
      if (result.ok) {
        setCorrecting(false);
        setReason("");
      } else {
        setMessage({ tone: "error", text: result.message });
      }
    });
  }

  return (
    <Card
      title="금융위원회 응답"
      action={
        <span className="rounded-full bg-[#fff1d6] px-2.5 py-0.5 text-caption font-bold text-[#8a5a00]">
          시연용
        </span>
      }
      className="border-dashed border-[#e8c98a]"
    >
      <p className="mb-3 text-small text-muted">
        금융위원회 연동은 시연 처리합니다. 실제 연동 후에는 응답이 자동으로
        반영됩니다.
      </p>
      <div className="flex flex-col gap-2">
        <FormMessage message={message} />
        {status === "SUBMITTED" && !correcting && (
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => respond("ACCEPT")}
              className="h-11 rounded-xl bg-[#8a5a00] text-body font-bold text-white transition hover:brightness-110 disabled:opacity-40"
            >
              수리 응답 받기
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setCorrecting(true)}
              className="h-11 rounded-xl border border-[#e8c98a] text-body font-bold text-[#8a5a00] transition hover:bg-[#fff8e6] disabled:opacity-40"
            >
              정정 요구 응답 받기
            </button>
          </>
        )}
        {status === "SUBMITTED" && correcting && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              respond("REQUEST_CORRECTION");
            }}
            className="flex flex-col gap-2"
          >
            <label htmlFor="mock-correction" className="text-small font-bold">
              정정 요구 사유
            </label>
            <textarea
              id="mock-correction"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="예: 투자위험요소 기재 보완"
              className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none focus:border-accent focus:bg-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCorrecting(false)}
                className="h-11 flex-1 rounded-xl border border-line text-body font-bold text-foreground/80"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={pending || reason.trim() === ""}
                className="h-11 flex-1 rounded-xl bg-[#8a5a00] text-body font-bold text-white disabled:opacity-40"
              >
                정정 요구 반영
              </button>
            </div>
          </form>
        )}
        {status === "ACCEPTED" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => respond("MAKE_EFFECTIVE")}
            className="h-11 rounded-xl bg-[#8a5a00] text-body font-bold text-white transition hover:brightness-110 disabled:opacity-40"
          >
            효력 발생 응답 받기
          </button>
        )}
      </div>
    </Card>
  );
}
