import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useDemoAuth } from "../hooks/demoAuth";

const codeSchema = z.string().regex(/^\d{6}$/);

export default function SimplePassword({
  register = false,
  onSuccess,
}: {
  register?: boolean;
  onSuccess: () => void;
}) {
  const auth = useDemoAuth();
  const { control, setValue, handleSubmit } = useForm({
    defaultValues: { code: "", again: "" },
  });
  const [code, again] = useWatch({ control, name: ["code", "again"] });
  const [error, setError] = useState("");

  const submit = handleSubmit((fields) => {
    if (!codeSchema.safeParse(fields.code).success) return;
    if (register && fields.code !== fields.again) {
      setError("두 번호가 다릅니다. 다시 확인해 주세요.");
      return;
    }
    if (register) auth.setSimplePassword(fields.code);
    else if (!auth.matchesSimplePassword(fields.code)) {
      setError(
        auth.hasSimplePassword
          ? "간편비밀번호가 일치하지 않아요."
          : "아이디로 로그인해 간편비밀번호를 먼저 등록해 주세요.",
      );
      return;
    }
    onSuccess();
  });

  function input(label: string, name: "code" | "again", value: string) {
    return (
      <label>
        {label}
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          required
          maxLength={6}
          minLength={6}
          pattern="[0-9]{6}"
          value={value}
          onChange={(event) => {
            setValue(name, event.target.value.replace(/\D/g, ""));
            setError("");
          }}
        />
      </label>
    );
  }

  return (
    <form className="auth-fields" onSubmit={submit}>
      <p className="auth-hint">
        이 브라우저에서 로그인할 때 사용하는 6자리 번호입니다.
      </p>
      {input("간편비밀번호 6자리", "code", code)}
      {register && input("간편비밀번호 확인", "again", again)}
      <button
        className="auth-primary"
        disabled={code.length !== 6 || (register && again.length !== 6)}
      >
        {register ? "간편비밀번호 등록" : "간편비밀번호로 로그인"}
      </button>
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
    </form>
  );
}
