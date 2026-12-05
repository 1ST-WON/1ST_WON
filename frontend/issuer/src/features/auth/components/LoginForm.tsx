import { useForm } from "react-hook-form";
import { useLocation } from "react-router-dom";
import { signInIssuer } from "@/shared/api/browser-auth";
import { ApiError } from "@/shared/api/errors";
import { isMockMode } from "@/shared/config/env";
import { TextField } from "@/shared/components/TextField";
import { zodResolver } from "@/shared/lib/zodResolver";
import { loginSchema, type LoginValues } from "../schema";

type LoginLocationState = { registeredLoginId?: string } | null;

const DEMO_ACCOUNT = { loginId: "ceo01", password: "demo1234" };

export function LoginForm() {
  const state = useLocation().state as LoginLocationState;
  const {
    register,
    handleSubmit,
    setError,
    resetField,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { loginId: state?.registeredLoginId ?? "", password: "" },
  });

  const submit = handleSubmit(async ({ loginId, password }) => {
    try {
      await signInIssuer(loginId, password);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      setError("root", { message: error.message });
      resetField("password");
    }
  });

  return (
    <form onSubmit={submit} noValidate>
      {state?.registeredLoginId && (
        <p className="mb-4 rounded-[10px] bg-brand-soft px-3 py-2 text-sm text-brand">
          가입이 완료되었어요. 로그인해 주세요.
        </p>
      )}
      <TextField
        label="아이디"
        autoComplete="username"
        autoFocus={!state?.registeredLoginId}
        error={errors.loginId?.message}
        {...register("loginId")}
      />
      <TextField
        label="비밀번호"
        type="password"
        autoComplete="current-password"
        autoFocus={Boolean(state?.registeredLoginId)}
        error={errors.password?.message}
        {...register("password")}
      />
      {errors.root && (
        <p role="alert" className="mb-3 text-[0.82rem] text-danger">
          {errors.root.message}
        </p>
      )}
      {isMockMode && (
        <div className="mb-4">
          <button
            type="button"
            onClick={() => {
              setValue("loginId", DEMO_ACCOUNT.loginId);
              setValue("password", DEMO_ACCOUNT.password);
            }}
            className="h-[46px] w-full cursor-pointer rounded-[10px] border border-dashed border-[#9dbfdc] bg-[#f3f8fc] font-bold text-brand hover:bg-[#e6f0fa]"
          >
            데모 계정 자동 입력
          </button>
          <p className="mt-2.5 text-center text-[0.84rem] text-[#8a95a2]">
            데모 계정 · 아이디 <code>{DEMO_ACCOUNT.loginId}</code> / 비밀번호{" "}
            <code>{DEMO_ACCOUNT.password}</code>
          </p>
        </div>
      )}
      <button
        type="submit"
        disabled={isSubmitting}
        className="mt-2 h-[55px] w-full cursor-pointer rounded-[10px] bg-brand text-base font-bold text-white hover:bg-brand-dark disabled:cursor-default disabled:opacity-70"
      >
        {isSubmitting ? "로그인 중…" : "로그인 →"}
      </button>
    </form>
  );
}
