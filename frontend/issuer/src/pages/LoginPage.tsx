import { Link } from "react-router-dom";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { LoginForm } from "@/features/auth/components/LoginForm";

export default function LoginPage() {
  return (
    <AuthShell
      heading={
        <>
          사업의 다음 성장,
          <br />
          함께 준비해요.
        </>
      }
      lead={
        <>
          새로운 자금조달의 가능성부터
          <br />
          발행 이후의 관리까지, 함께해요.
        </>
      }
      title="로그인"
      description="발행인 계정으로 로그인해 업무 화면으로 이동하세요."
      footer={
        <>
          계정이 없으신가요?{" "}
          <Link to="/signup" className="font-bold text-brand">
            회원가입
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
