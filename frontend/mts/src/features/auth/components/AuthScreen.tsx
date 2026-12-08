import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Icon } from "@/shared/components/Icon";
import { StatusBar } from "@/shared/components/MtsNavigation";
import { requestMessage } from "@/shared/api/client";
import AccountStatus from "@/features/account/components/AccountStatus";
import { register as registerInvestor } from "../api/auth";
import { PasskeyUnavailable, registerPasskey } from "../api/passkeys";
import { useAuth } from "../hooks/useAuth";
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
const signupSchema = z.object({
  loginId: z.string().regex(/^[a-z][a-z0-9]{3,19}$/),
  password: z.string().regex(/^(?=.*[A-Za-z])(?=.*[0-9])[!-~]{8,64}$/),
  name: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^\P{Cc}+$/u),
});

const signupSteps = ["정보 입력", "계좌 개설", "투자 시작"] as const;

function SignupSteps({ current }: { current: (typeof signupSteps)[number] }) {
  return (
    <ol className="signup-steps" aria-label="가입 순서">
      {signupSteps.map((step) => (
        <li
          key={step}
          className={step === current ? "on" : undefined}
          aria-current={step === current ? "step" : undefined}
        >
          {step}
        </li>
      ))}
    </ol>
  );
}

function Signup({
  back,
  onRegistered,
}: {
  back: () => void;
  onRegistered: (loginId: string, message: string) => void;
}) {
  const { signIn } = useAuth();
  const {
    register,
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm({
    defaultValues: { loginId: "", password: "", name: "" },
  });
  const [error, setError] = useState("");
  const fields = useWatch({ control });
  const submit = handleSubmit(async (values) => {
    const result = signupSchema.safeParse(values);
    if (!result.success) return;
    setError("");
    try {
      await registerInvestor(result.data);
    } catch (error) {
      setError(requestMessage(error));
      return;
    }
    try {
      await signIn({
        loginId: result.data.loginId,
        password: result.data.password,
      });
    } catch (error) {
      onRegistered(
        result.data.loginId,
        `회원가입을 완료했어요. 로그인해 주세요. ${requestMessage(error)}`,
      );
    }
  });
  return (
    <form className="signup" onSubmit={submit}>
      <SignupSteps current="정보 입력" />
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
            영문 소문자로 시작하는 영문 소문자·숫자 4~20자
          </small>
        </label>
        <label className="field">
          비밀번호
          <input
            type="password"
            autoComplete="new-password"
            maxLength={64}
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
            영문과 숫자를 포함해 8~64자
          </small>
        </label>
      </fieldset>
      <fieldset>
        <legend>증권계좌 정보</legend>
        <label className="field">
          이름
          <input
            autoComplete="name"
            maxLength={50}
            placeholder="실명"
            {...register("name")}
          />
        </label>
        <small>계좌 비밀번호는 다음 계좌 개설 단계에서 설정해요.</small>
      </fieldset>
      <button
        className="auth-primary"
        disabled={isSubmitting || !signupSchema.safeParse(fields).success}
      >
        {isSubmitting ? "가입 처리 중…" : "가입하고 계좌 개설하기"}
      </button>
      <button type="button" className="auth-link" onClick={back}>
        이미 계정이 있어요 · 로그인
      </button>
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
    </form>
  );
}

export default function AuthScreen({
  initialMethod,
  onBack,
  onDone,
  onStartInvesting,
}: {
  initialMethod: AuthMethod;
  onBack: () => void;
  onDone: () => void;
  onStartInvesting: () => void;
}) {
  const {
    signedIn,
    session,
    signIn,
    signInWithPasskey,
    signOut,
    sessionNotice,
  } = useAuth();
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
  const [usingPasskey, setUsingPasskey] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { isSubmitting },
  } = useForm({
    defaultValues: { username: "", password: "" },
  });
  const [username, password] = useWatch({
    control,
    name: ["username", "password"],
  });

  async function handlePasskey() {
    setError("");
    setNotice("");
    setUsingPasskey(true);
    try {
      if (session) {
        await registerPasskey(session.accessToken);
        setNotice("패스키를 등록했어요.");
      } else {
        await signInWithPasskey();
        onDone();
      }
    } catch (failure) {
      if (failure instanceof DOMException) {
        setError(
          "기기 인증을 완료하지 못했어요. 다시 시도하거나 아이디로 로그인해 주세요.",
        );
      } else {
        setError(
          failure instanceof PasskeyUnavailable
            ? failure.message
            : requestMessage(failure),
        );
      }
    } finally {
      setUsingPasskey(false);
    }
  }

  const submit = handleSubmit(async ({ username, password }) => {
    setError("");
    setNotice("");
    try {
      await signIn({ loginId: username, password });
      if (initialMethod !== "register-simple") onDone();
    } catch (error) {
      setError(requestMessage(error));
    }
  });

  async function handleLogout() {
    setSigningOut(true);
    setError("");
    try {
      await signOut();
      onDone();
    } catch (error) {
      setSignup(false);
      setNotice("이 브라우저에서 로그아웃했어요.");
      setError(requestMessage(error));
    } finally {
      setSigningOut(false);
    }
  }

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
        {(!signedIn || !signup) && (
          <>
            <h1>{signedIn ? "로그인 관리" : signup ? "회원가입" : "로그인"}</h1>
            <p className="auth-intro">
              {signedIn
                ? "로그인했어요."
                : signup
                  ? "가입한 뒤 증권계좌를 개설하면 청약·거래를 시작할 수 있어요."
                  : setupSimple
                    ? "간편비밀번호를 등록하려면 먼저 로그인해 주세요."
                    : "등록한 아이디와 비밀번호로 로그인해 주세요."}
            </p>
          </>
        )}
        {!signedIn && sessionNotice && (
          <p role="status" className="auth-notice">
            {sessionNotice}
          </p>
        )}
        {signedIn && signup ? (
          <div className="auth-fields">
            <AccountStatus
              beforeActivation={
                <>
                  <h1>계좌 개설</h1>
                  <p className="auth-intro">
                    가입을 완료했어요. 모의 증권계좌를 개설할 수 있어요.
                  </p>
                  <SignupSteps current="계좌 개설" />
                </>
              }
            >
              <h1>투자 시작</h1>
              <p className="auth-intro" role="status">
                모의 증권계좌 개설을 완료했어요.
              </p>
              <SignupSteps current="투자 시작" />
              <button className="auth-primary" onClick={onStartInvesting}>
                투자 시작하기
              </button>
            </AccountStatus>
            <button className="auth-link" onClick={onDone}>
              MY로 돌아가기
            </button>
          </div>
        ) : !signedIn && signup ? (
          <Signup
            onRegistered={(loginId, message) => {
              setSignup(false);
              setTab("password");
              setValue("username", loginId);
              setValue("password", "");
              setNotice(message);
            }}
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
                    disabled={usingPasskey}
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
              <SimplePassword
                onSuccess={() =>
                  setNotice("간편비밀번호 로그인은 추후 연동할 예정이에요.")
                }
              />
            ) : tab === "password" ? (
              <form className="auth-fields" onSubmit={submit}>
                <label>
                  아이디
                  <input
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={20}
                    required
                    {...register("username")}
                  />
                </label>
                <label>
                  비밀번호
                  <input
                    type="password"
                    autoComplete="current-password"
                    maxLength={64}
                    required
                    {...register("password")}
                  />
                </label>
                <button
                  className="auth-primary"
                  disabled={
                    isSubmitting || !username.trim() || !password.trim()
                  }
                >
                  {isSubmitting ? "로그인 중…" : "로그인"}
                </button>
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
                  disabled={usingPasskey}
                  onClick={() => void handlePasskey()}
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
            <AccountStatus />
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
              <button
                className="auth-secondary"
                disabled={usingPasskey}
                onClick={() => void handlePasskey()}
              >
                패스키 등록
              </button>
            </section>
            <button
              className="auth-link"
              disabled={signingOut || usingPasskey}
              onClick={() => void handleLogout()}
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
