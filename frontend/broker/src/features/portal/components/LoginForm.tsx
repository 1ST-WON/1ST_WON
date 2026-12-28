import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertCircleIcon } from "@/shared/ui/icons";
import { BrokerAuthError, signInBroker } from "@/shared/api/browser-auth";
import {
  reviewerGuideReturn,
  reviewerTourSeenKey,
} from "../guide/reviewerTourState";

const FALLBACK_ERROR =
  "로그인 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.";

/** 개발 환경(import.meta.env.DEV)에서만 노출되는 시연용 계정. */
const DEMO_ACCOUNT = { id: "admin", password: "1234" };

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const UserIcon = ({ className }: { className?: string }) => (
  <svg {...iconProps} className={className}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
  </svg>
);

const LockIcon = ({ className }: { className?: string }) => (
  <svg {...iconProps} className={className}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

const EyeIcon = ({ className, off }: { className?: string; off: boolean }) => (
  <svg {...iconProps} className={className}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
);

/** glass: 영상 위에 뜨는 반투명 로그인 창에서 쓰는 모양. 아니면 흰 카드 안의 모양. */
export function LoginForm({ glass = false }: { glass?: boolean }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const canSubmit = employeeId.trim() !== "" && password !== "" && !submitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await signInBroker(employeeId.trim(), password);
      const target = reviewerGuideReturn(state?.guideReturn);
      if (!target) sessionStorage.removeItem(reviewerTourSeenKey);
      navigate(target ?? "/dashboard", { replace: true });
    } catch (error) {
      setError(
        error instanceof BrokerAuthError ? error.message : FALLBACK_ERROR,
      );
      setPassword("");
    } finally {
      setSubmitting(false);
    }
  }

  const failed = error !== null;
  const labelClass = `flex flex-col gap-2 text-small font-bold ${glass ? "text-white" : ""}`;
  const inputClass = `h-[52px] w-full rounded-xl border pl-11 pr-11 text-body font-normal text-foreground outline-none transition [&:-webkit-autofill]:[-webkit-box-shadow:0_0_0_100px_#fff_inset] ${
    glass
      ? `bg-white/90 focus:bg-white focus:shadow-[0_0_0_3px_rgb(255_255_255/0.45)] ${failed ? "border-up" : "border-transparent"}`
      : `bg-[#f4f7fb] focus:bg-white focus:shadow-[0_0_0_3px_rgb(0_103_172/0.14)] ${
          failed
            ? "border-up focus:border-up"
            : "border-line focus:border-brand"
        }`
  }`;
  const iconClass =
    "pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted";

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-8 flex flex-col gap-5"
      noValidate
    >
      <label className={labelClass}>
        직원 ID
        <span className="relative block">
          <UserIcon className={iconClass} />
          <input
            type="text"
            autoComplete="username"
            value={employeeId}
            aria-invalid={failed}
            aria-describedby={failed ? "login-error" : undefined}
            onChange={(event) => {
              setEmployeeId(event.target.value);
              setError(null);
            }}
            className={inputClass}
          />
        </span>
      </label>
      <label className={labelClass}>
        비밀번호
        <span className="relative block">
          <LockIcon className={iconClass} />
          <input
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            aria-invalid={failed}
            aria-describedby={failed ? "login-error" : undefined}
            onChange={(event) => {
              setPassword(event.target.value);
              setError(null);
            }}
            className={inputClass}
          />
          <button
            type="button"
            aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((current) => !current)}
            className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition hover:bg-black/5 hover:text-foreground"
          >
            <EyeIcon off={showPassword} className="h-5 w-5" />
          </button>
        </span>
      </label>

      {import.meta.env.DEV && (
        <div className="-mt-1 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              setEmployeeId(DEMO_ACCOUNT.id);
              setPassword(DEMO_ACCOUNT.password);
              setError(null);
            }}
            className={`h-11 rounded-xl border border-dashed text-small font-bold transition ${
              glass
                ? "border-white/50 bg-white/10 text-white hover:bg-white/20"
                : "border-brand/40 bg-brand/5 text-brand hover:bg-brand/10"
            }`}
          >
            데모 계정 자동 입력
          </button>
          <p
            className={`text-center text-small ${glass ? "text-white/75" : "text-muted"}`}
          >
            데모 계정 · ID <code>{DEMO_ACCOUNT.id}</code> / 비밀번호{" "}
            <code>{DEMO_ACCOUNT.password}</code>
          </p>
        </div>
      )}

      {failed && (
        <p
          id="login-error"
          role="alert"
          className={`flex items-start gap-2 rounded-xl px-3.5 py-3 text-small font-medium text-up ${
            glass ? "bg-white/95" : "bg-[#fdecee]"
          }`}
        >
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={!canSubmit}
        className={`h-[52px] rounded-xl text-lead font-bold text-white transition disabled:cursor-not-allowed disabled:shadow-none ${
          glass
            ? "bg-accent shadow-[0_8px_22px_rgb(0_103_172/0.5)] hover:bg-brand disabled:bg-white/20 disabled:text-white/55"
            : "bg-brand shadow-[0_4px_12px_rgb(0_103_172/0.28)] hover:bg-brand-dark disabled:bg-brand/40"
        }`}
      >
        {submitting ? "확인 중…" : "로그인"}
      </button>
    </form>
  );
}
