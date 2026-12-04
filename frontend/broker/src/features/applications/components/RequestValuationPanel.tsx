import { useState, useTransition } from "react";
import { Card } from "@/shared/ui/Card";
import { AlertCircleIcon } from "@/shared/ui/icons";
import { requestExternalValuationAction } from "../actions";

/** 외부 평가기관에 심사·가치평가를 요청한다. 요청해야 평가 결과가 나타난다. */
export function RequestValuationPanel({
  applicationId,
  resubmission,
}: {
  applicationId: string;
  resubmission: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function request() {
    setError(null);
    startTransition(async () => {
      const result = await requestExternalValuationAction(applicationId);
      if (result.ok) setConfirming(false);
      else setError(result.message);
    });
  }

  return (
    <Card
      title={
        resubmission ? "외부 심사·가치평가 재요청" : "외부 심사·가치평가 요청"
      }
    >
      <p className="text-body text-foreground/85">
        {resubmission
          ? "반려된 평가 결과를 대체할 새 평가를 외부 평가기관에 다시 요청합니다."
          : "아직 평가 결과가 없습니다. 외부 평가기관에 사업의 심사·가치평가를 요청하면 평가금액과 산정 근거가 결과로 표시됩니다."}
      </p>
      <dl className="mt-4 grid grid-cols-[110px_1fr] gap-y-2 rounded-xl bg-[#f4f7fb] px-4 py-3 text-small">
        <dt className="text-muted">요청 기관</dt>
        <dd className="font-medium">한국IP평가원</dd>
        <dt className="text-muted">요청 방식</dt>
        <dd className="font-medium">사업 정보·제출 서류 전달 후 결과 수신</dd>
      </dl>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
        >
          {error}
        </p>
      )}

      {confirming ? (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-accent/30 bg-brand-soft px-4 py-3">
          <p className="flex items-start gap-2 text-body font-medium">
            <AlertCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
            외부 평가기관에 평가를 요청할까요? 요청 이력은 처리 이력에 남습니다.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="h-11 flex-1 rounded-xl border border-line bg-white text-body font-bold text-foreground/80 hover:border-accent hover:text-accent"
            >
              취소
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={request}
              className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:opacity-40"
            >
              {pending ? "요청 중…" : "요청하기"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="mt-4 h-11 w-full rounded-xl bg-accent text-body font-bold text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] transition hover:brightness-95"
        >
          {resubmission
            ? "외부 심사·가치평가 재요청"
            : "외부 심사·가치평가 요청"}
        </button>
      )}
    </Card>
  );
}
