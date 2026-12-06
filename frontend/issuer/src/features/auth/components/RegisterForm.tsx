import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import {
  currentIssuerSession,
  registerIssuer,
} from "@/shared/api/browser-auth";
import { ApiError, DUPLICATE_LOGIN_ID } from "@/shared/api/errors";
import { TextField } from "@/shared/components/TextField";
import { zodResolver } from "@/shared/lib/zodResolver";
import { registerSchema, type RegisterValues } from "../schema";

export function RegisterForm() {
  const navigate = useNavigate();
  // 가입 응답이 늦게 오는 동안 화면을 떠났거나 로그인 상태가 바뀌었으면 로그인 화면으로 끌고 가지 않는다.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const {
    register,
    handleSubmit,
    setError,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { loginId: "", password: "", passwordConfirm: "" },
  });

  const signUp = async ({ loginId, password }: RegisterValues) => {
    const started = currentIssuerSession();
    try {
      await registerIssuer(loginId, password);
      if (!mounted.current || currentIssuerSession() !== started) return;
      navigate("/login", {
        replace: true,
        state: { registeredLoginId: loginId },
      });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === DUPLICATE_LOGIN_ID) {
        setError("loginId", { message: error.message });
      } else {
        setError("root", { message: error.message });
      }
      resetField("password");
      resetField("passwordConfirm");
    }
  };

  return (
    <form onSubmit={(event) => handleSubmit(signUp)(event)} noValidate>
      <TextField
        label="아이디"
        placeholder="영문 소문자로 시작, 소문자·숫자 4~20자"
        autoComplete="username"
        autoFocus
        error={errors.loginId?.message}
        {...register("loginId")}
      />
      <TextField
        label="비밀번호"
        type="password"
        placeholder="영문·숫자 포함 8자 이상"
        autoComplete="new-password"
        error={errors.password?.message}
        {...register("password")}
      />
      <TextField
        label="비밀번호 확인"
        type="password"
        autoComplete="new-password"
        error={errors.passwordConfirm?.message}
        {...register("passwordConfirm")}
      />
      {errors.root && (
        <p role="alert" className="mb-3 text-[0.82rem] text-danger">
          {errors.root.message}
        </p>
      )}
      <button
        type="submit"
        disabled={isSubmitting}
        className="mt-2 h-[55px] w-full cursor-pointer rounded-[10px] bg-brand text-base font-bold text-white hover:bg-brand-dark disabled:cursor-default disabled:opacity-70"
      >
        {isSubmitting ? "가입 중…" : "가입하기 →"}
      </button>
    </form>
  );
}
