import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import "./demo-account-confirmation.css";

const mockPin = "2468";
const pinSchema = z.literal(mockPin);
const realPinSchema = z.string().regex(/^[0-9]{4}$/);

export default function DemoAccountConfirmation({
  title,
  description,
  onConfirm,
  onVerify,
  busy = false,
}: {
  title: string;
  description: string;
  onConfirm?: () => string | undefined;
  onVerify?: (pin: string) => Promise<void>;
  busy?: boolean;
}) {
  const { control, setValue, handleSubmit } = useForm({
    defaultValues: { pin: "" },
  });
  const pin = useWatch({ control, name: "pin" });
  const [error, setError] = useState("");

  const confirm = handleSubmit(async (form) => {
    setValue("pin", "");
    if (onVerify && realPinSchema.safeParse(form.pin).success) {
      await onVerify(form.pin);
      return;
    }
    if (!pinSchema.safeParse(form.pin).success) {
      setError("계좌비밀번호가 일치하지 않아요.");
      return;
    }
    setError(onConfirm?.() ?? "");
  });

  return (
    <section className="auth-fields">
      <div className="auth-summary">
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      <form className="auth-fields" onSubmit={confirm}>
        <label>
          계좌비밀번호 4자리
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9]{4}"
            maxLength={4}
            required
            value={pin}
            onChange={(event) =>
              setValue("pin", event.target.value.replace(/\D/g, ""))
            }
          />
        </label>
        {!onVerify && (
          <p className="auth-hint">로컬 데모 계좌비밀번호는 {mockPin}입니다.</p>
        )}
        <button className="auth-primary" disabled={busy || pin.length !== 4}>
          인증하기
        </button>
      </form>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
