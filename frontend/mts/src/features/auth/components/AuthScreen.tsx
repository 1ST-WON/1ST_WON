import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Icon } from "@/shared/components/Icon";
import { StatusBar } from "@/shared/components/MtsNavigation";
import {
  demoName,
  demoPassword,
  demoUsername,
  useDemoAuth,
} from "../hooks/demoAuth";
import SimplePassword from "./SimplePassword";
import "./auth-screen.css";

export type AuthMethod =
  "password" | "passkey" | "simple" | "signup" | "register-simple";
type LoginTab = Exclude<AuthMethod, "signup" | "register-simple">;
const methods: [LoginTab, string][] = [
  ["password", "아이디 로그인"],
  ["passkey", "패스키"],
  ["simple", "간편비밀번호"],
];
const credentials = z.object({
  username: z.literal(demoUsername),
  password: z.literal(demoPassword),
});
const signupSchema = z.object({
  loginId: z.string().regex(/^[A-Za-z0-9_]{4,20}$/),
  password: z.string().min(8),
  name: z.string().trim().min(1),
  accountPin: z.string().regex(/^\d{4}$/),
});

function Signup({ back }: { back: () => void }) {
  const { register, control, handleSubmit } = useForm({
    defaultValues: { loginId: "", password: "", name: "", accountPin: "" },
  });
  const [notice, setNotice] = useState("");
  const fields = useWatch({ control });
  const submit = handleSubmit((values) => {
    if (signupSchema.safeParse(values).success)
      setNotice("회원가입과 계좌 개설은 API 연동 단계에서 이용할 수 있어요.");
  });
  return (
    <form className="signup" onSubmit={submit}>
      <ol className="signup-steps" aria-label="가입 순서">
        <li className="on">정보 입력</li>
        <li>계좌 개설</li>
        <li>투자 시작</li>
      </ol>
      <fieldset>
        <legend>로그인 정보</legend>
        <label className="field">
          아이디
          <input
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={20}
            placeholder="영문·숫자 4~20자"
            {...register("loginId")}
          />
          <small
            className={
              signupSchema.shape.loginId.safeParse(fields.loginId).success
                ? "ok"
                : ""
            }
          >
            영문·숫자·밑줄 4~20자
          </small>
        </label>
        <label className="field">
          비밀번호
          <input
            type="password"
            autoComplete="new-password"
            maxLength={256}
            placeholder="8자 이상"
            {...register("password")}
          />
          <small
            className={
              signupSchema.shape.password.safeParse(fields.password).success
                ? "ok"
                : ""
            }
          >
            8자 이상
          </small>
        </label>
      </fieldset>
      <fieldset>
        <legend>증권계좌 정보</legend>
        <label className="field">
          이름
          <input
            autoComplete="name"
            maxLength={30}
            placeholder="실명"
            {...register("name")}
          />
        </label>
        <label className="field">
          계좌비밀번호
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            placeholder="숫자 4자리"
            {...register("accountPin")}
          />
          <small
            className={
              signupSchema.shape.accountPin.safeParse(fields.accountPin).success
                ? "ok"
                : ""
            }
          >
            주문·청약을 승인할 때 입력해요
          </small>
        </label>
      </fieldset>
      <button
        className="auth-primary"
        disabled={!signupSchema.safeParse(fields).success}
      >
        가입하고 계좌 개설하기
      </button>
      <button type="button" className="auth-link" onClick={back}>
        이미 계정이 있어요 · 로그인
      </button>
      {notice && (
        <p role="status" className="auth-notice">
          {notice}
        </p>
      )}
    </form>
  );
}

export default function AuthScreen({
  initialMethod,
  onBack,
  onDone,
}: {
  initialMethod: AuthMethod;
  onBack: () => void;
  onDone: () => void;
}) {
  const { signedIn, setSignedIn } = useDemoAuth();
  const [tab, setTab] = useState<LoginTab>(
    initialMethod === "signup" || initialMethod === "register-simple"
      ? "password"
      : initialMethod,
  );
  const [setupSimple, setSetupSimple] = useState(
    initialMethod === "register-simple",
  );
  const [signup, setSignup] = useState(initialMethod === "signup");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { control, register, handleSubmit, setValue } = useForm({
    defaultValues: { username: "", password: "" },
  });
  const [username, password] = useWatch({
    control,
    name: ["username", "password"],
  });

  function onLogin() {
    setSignedIn(true);
    if (initialMethod !== "register-simple") onDone();
  }

  function useMockPasskey() {
    setNotice("패스키의 기기 인증은 API 연동 단계에서 이용할 수 있어요.");
  }

  const submit = handleSubmit((fields) => {
    if (credentials.safeParse(fields).success) onLogin();
    else setError("아이디 또는 비밀번호가 일치하지 않아요.");
  });

  return (
    <div className="auth-screen">
      <StatusBar page="my" />
      <header className="auth-bar">
        <button aria-label="MY로 돌아가기" onClick={onBack}>
          <Icon name="back" />
        </button>
        <span>우리투자증권</span>
      </header>
      <main className="auth-body">
        {!signup && (
          <img
            className="auth-shield"
            src={`${import.meta.env.BASE_URL}images/shield.png`}
            alt=""
            aria-hidden="true"
          />
        )}
        <h1>{signedIn ? "로그인 관리" : signup ? "회원가입" : "로그인"}</h1>
        <p className="auth-intro">
          {signedIn
            ? `${demoName}님으로 로그인했어요.`
            : signup
              ? "가입한 뒤 증권계좌를 개설하면 청약·거래를 시작할 수 있어요."
              : setupSimple
                ? "간편비밀번호를 등록하려면 먼저 로그인해 주세요."
                : "WON COIN 데모 계정으로 이용하세요."}
        </p>
        {!signedIn && signup ? (
          <Signup
            back={() => {
              setSignup(false);
              setError("");
            }}
          />
        ) : !signedIn ? (
          <>
            <div className="auth-tabs" aria-label="로그인 방식">
              {methods
                .filter(([method]) => !setupSimple || method !== "simple")
                .map(([method, label]) => (
                  <button
                    key={method}
                    aria-pressed={tab === method}
                    onClick={() => {
                      setTab(method);
                      setValue("password", "");
                      setError("");
                      setNotice("");
                    }}
                  >
                    {label}
                  </button>
                ))}
            </div>
            {tab === "simple" ? (
              <SimplePassword onSuccess={onLogin} />
            ) : tab === "password" ? (
              <form className="auth-fields" onSubmit={submit}>
                <label>
                  아이디
                  <input
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={100}
                    required
                    {...register("username")}
                  />
                </label>
                <label>
                  비밀번호
                  <input
                    type="password"
                    autoComplete="current-password"
                    maxLength={256}
                    required
                    {...register("password")}
                  />
                </label>
                <button
                  className="auth-primary"
                  disabled={!username || !password}
                >
                  로그인
                </button>
                <button
                  type="button"
                  className="auth-secondary"
                  onClick={() => {
                    setValue("username", demoUsername);
                    setValue("password", demoPassword);
                    setError("");
                  }}
                >
                  데모 계정 자동 입력
                </button>
                <p className="auth-hint">
                  데모 아이디 <b>{demoUsername}</b> · 비밀번호{" "}
                  <b>{demoPassword}</b>
                </p>
              </form>
            ) : (
              <div className="auth-fields">
                <p>
                  등록한 패스키로 로그인하세요. 기기에서 Face ID, 지문 또는 화면
                  잠금 방식으로 확인합니다.
                </p>
                <button
                  type="button"
                  className="auth-primary"
                  onClick={useMockPasskey}
                >
                  패스키로 로그인
                </button>
                <p className="auth-hint">
                  처음이라면 아이디로 로그인한 뒤 ‘패스키 등록’을 선택하세요.
                </p>
              </div>
            )}
            <button
              type="button"
              className="auth-link"
              onClick={() => {
                setSignup(true);
                setError("");
                setNotice("");
              }}
            >
              처음이신가요? 회원가입
            </button>
          </>
        ) : (
          <div className="auth-fields">
            <section className="auth-group">
              <h2>간편비밀번호</h2>
              {setupSimple ? (
                <SimplePassword
                  register
                  onSuccess={() => {
                    setSetupSimple(false);
                    setNotice("간편비밀번호를 등록했습니다.");
                    if (initialMethod === "register-simple") onDone();
                  }}
                />
              ) : (
                <button
                  className="auth-secondary"
                  onClick={() => setSetupSimple(true)}
                >
                  간편비밀번호 등록·변경
                </button>
              )}
            </section>
            <section className="auth-group">
              <h2>간편인증</h2>
              <p>기기에서 사용할 패스키를 등록하세요.</p>
              <button className="auth-secondary" onClick={useMockPasskey}>
                패스키 등록
              </button>
            </section>
            <button
              className="auth-link"
              onClick={() => {
                setSignedIn(false);
                onDone();
              }}
            >
              로그아웃
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="auth-notice">
            {notice}
          </p>
        )}
      </main>
    </div>
  );
}
