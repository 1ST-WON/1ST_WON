import { useState, useTransition, type ReactNode } from "react";
import { Card } from "@/shared/ui/Card";
import { FormMessage } from "@/shared/ui/form";
import { mockDepositoryAction, mockKostoAction } from "../actions";
import type { IssuanceRequestStatus } from "../types";

const mockButton =
  "h-11 rounded-xl bg-[#8a5a00] text-body font-bold text-white transition hover:brightness-110 disabled:opacity-40";
const mockOutline =
  "h-11 rounded-xl border border-[#e8c98a] text-body font-bold text-[#8a5a00] transition hover:bg-[#fff8e6] disabled:opacity-40";

function MockCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card
      title={title}
      action={
        <span className="rounded-full bg-[#fff1d6] px-2.5 py-0.5 text-caption font-bold text-[#8a5a00]">
          시연용
        </span>
      }
      className="border-dashed border-[#e8c98a]"
    >
      <p className="mb-3 text-small text-muted">{description}</p>
      <div className="flex flex-col gap-2">{children}</div>
    </Card>
  );
}

function useMockAction() {
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  function run(
    action: () => Promise<{ ok: true } | { ok: false; message: string }>,
  ) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setMessage({ tone: "error", text: result.message });
    });
  }
  return { message, pending, run };
}

/** 모의 KoSTO 응답. 실제 연동 후에는 응답이 자동으로 반영된다. */
export function MockKostoPanel({
  applicationId,
  status,
}: {
  applicationId: string;
  status: IssuanceRequestStatus;
}) {
  const { message, pending, run } = useMockAction();
  const [reason, setReason] = useState("네트워크 오류로 처리 실패");
  return (
    <MockCard title="KoSTO 응답" description="KoSTO 연동은 시연 처리합니다.">
      <FormMessage message={message} />
      {status === "RECEIVED" && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(() => mockKostoAction(applicationId, "PROCESSING"))
          }
          className={mockButton}
        >
          처리 중 응답 받기
        </button>
      )}
      {status === "PROCESSING" && (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              run(() => mockKostoAction(applicationId, "COMPLETE"))
            }
            className={mockButton}
          >
            완료 응답 받기
          </button>
          <label htmlFor="kosto-fail" className="mt-1 text-small font-bold">
            실패 사유
          </label>
          <input
            id="kosto-fail"
            value={reason}
            maxLength={200}
            onChange={(event) => setReason(event.target.value)}
            className="h-10 rounded-xl border border-line bg-[#f4f7fb] px-3 text-small outline-none focus:border-accent focus:bg-white"
          />
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              run(() => mockKostoAction(applicationId, "FAIL", reason))
            }
            className={mockOutline}
          >
            실패 응답 받기
          </button>
        </>
      )}
    </MockCard>
  );
}

/** 모의 예탁결제원 전자등록 결과. 불일치 결과로 보류·알림 흐름을 시연할 수 있다. */
export function MockDepositoryPanel({
  applicationId,
}: {
  applicationId: string;
}) {
  const { message, pending, run } = useMockAction();
  return (
    <MockCard
      title="예탁결제원 결과"
      description="예탁원 전자등록·총량관리 연동은 시연 처리합니다."
    >
      <FormMessage message={message} />
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => mockDepositoryAction(applicationId, "MATCH"))}
        className={mockButton}
      >
        등록 결과 받기 (수량 일치)
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          run(() => mockDepositoryAction(applicationId, "MISMATCH"))
        }
        className={mockOutline}
      >
        등록 결과 받기 (불일치 시뮬레이션)
      </button>
    </MockCard>
  );
}
