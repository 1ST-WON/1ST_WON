import { useState, useTransition } from "react";
import { FormMessage, primaryButtonClass } from "@/shared/ui/form";
import { requestIssuanceAction } from "../actions";

/**
 * 발행 요청 버튼. Idempotency-Key는 화면을 열 때 만들고 성공하면 새로 만든다.
 * 두 번 눌러도, 응답을 못 받아 다시 보내도 요청은 하나만 생긴다.
 */
export function IssuanceRequestButton({
  applicationId,
  label,
}: {
  applicationId: string;
  label: string;
}) {
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function request() {
    setMessage(null);
    startTransition(async () => {
      const result = await requestIssuanceAction(applicationId, idempotencyKey);
      if (result.ok) setIdempotencyKey(crypto.randomUUID());
      else setMessage({ tone: "error", text: result.message });
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={request}
        className={primaryButtonClass}
      >
        {pending ? "요청 중…" : label}
      </button>
      <FormMessage message={message} />
    </div>
  );
}
