import { useState, useTransition } from "react";
import { Card } from "@/shared/ui/Card";
import {
  FormField,
  FormMessage,
  inputClass,
  primaryButtonClass,
} from "@/shared/ui/form";
import { cancelPublicationAction, schedulePublicationAction } from "../actions";
import type { PublicationPhase } from "../types";

interface PublicationFormProps {
  applicationId: string;
  phase: PublicationPhase;
  allMet: boolean;
  /** 입력 하한(한국 시간 datetime-local 값) */
  minLocal: string;
  scheduled?: {
    openLocal: string;
    closeLocal: string;
    remaining?: string;
    scheduledBy: string;
  };
}

export function PublicationForm({
  applicationId,
  phase,
  allMet,
  minLocal,
  scheduled,
}: PublicationFormProps) {
  const [openAt, setOpenAt] = useState("");
  const [closeAt, setCloseAt] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const orderError =
    openAt && closeAt && closeAt <= openAt
      ? "마감 일시는 개시 일시 이후여야 합니다."
      : null;
  const canSchedule =
    allMet && !pending && openAt !== "" && closeAt !== "" && !orderError;

  function schedule() {
    setMessage(null);
    startTransition(async () => {
      const result = await schedulePublicationAction(applicationId, {
        openAtLocal: openAt,
        closeAtLocal: closeAt,
      });
      setMessage(result.ok ? null : { tone: "error", text: result.message });
    });
  }

  function cancel() {
    setMessage(null);
    startTransition(async () => {
      const result = await cancelPublicationAction(applicationId);
      if (result.ok) setConfirming(false);
      else setMessage({ tone: "error", text: result.message });
    });
  }

  if (scheduled) {
    return (
      <Card title="공개 일정">
        <dl className="grid gap-3 sm:grid-cols-2">
          {[
            ["청약 개시", scheduled.openLocal.replace("T", " ")],
            ["청약 마감", scheduled.closeLocal.replace("T", " ")],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-[#f1f5fb] px-4 py-3">
              <dt className="text-small text-muted">{label}</dt>
              <dd className="mt-1 text-lead font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-small text-muted">
          {phase === "SCHEDULED" && scheduled.remaining && (
            <>
              청약 개시까지{" "}
              <span className="font-bold text-accent">
                {scheduled.remaining}
              </span>{" "}
              남았습니다. 개시 일시가 되면 MTS에서 청약할 수 있습니다.
            </>
          )}
          {phase === "OPEN" &&
            "청약이 진행 중입니다. MTS에서 청약할 수 있습니다."}
          {phase === "CLOSED" && "청약 기간이 끝났습니다."} (예약{" "}
          {scheduled.scheduledBy})
        </p>

        {phase === "SCHEDULED" && (
          <div className="mt-4 border-t border-line pt-4">
            <FormMessage message={message} />
            {confirming ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <p className="mr-auto text-small font-medium">
                  공개 예약을 취소할까요?
                </p>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="h-10 rounded-xl border border-line px-4 text-small font-bold text-foreground/80"
                >
                  아니요
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={cancel}
                  className="h-10 rounded-xl bg-up px-4 text-small font-bold text-white disabled:opacity-40"
                >
                  {pending ? "취소 중…" : "예약 취소"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="h-10 rounded-xl border border-[#f3c4c9] px-4 text-small font-bold text-up transition hover:bg-[#fdecee]"
              >
                공개 예약 취소
              </button>
            )}
          </div>
        )}
      </Card>
    );
  }

  return (
    <Card title="공개 예약">
      <fieldset
        disabled={!allMet || pending}
        className="grid gap-4 sm:grid-cols-2"
      >
        <FormField id="pub-open" label="청약 개시 일시 (한국 시간)">
          <input
            id="pub-open"
            type="datetime-local"
            min={minLocal}
            value={openAt}
            onChange={(event) => {
              setMessage(null);
              setOpenAt(event.target.value);
            }}
            className={`${inputClass} tabular-nums`}
          />
        </FormField>
        <FormField
          id="pub-close"
          label="청약 마감 일시 (한국 시간)"
          error={orderError}
        >
          <input
            id="pub-close"
            type="datetime-local"
            min={openAt || minLocal}
            value={closeAt}
            onChange={(event) => {
              setMessage(null);
              setCloseAt(event.target.value);
            }}
            className={`${inputClass} tabular-nums`}
          />
        </FormField>
      </fieldset>
      {!allMet && (
        <p className="mt-3 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up">
          공개 조건을 모두 충족해야 공개 예약을 할 수 있습니다.
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
        <div className="mr-auto min-w-0">
          <FormMessage message={message} />
        </div>
        <button
          type="button"
          disabled={!canSchedule}
          onClick={schedule}
          className={primaryButtonClass}
        >
          {pending ? "예약 중…" : "공개 예약"}
        </button>
      </div>
    </Card>
  );
}
