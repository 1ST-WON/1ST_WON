import { Link } from "react-router-dom";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { RegisterForm } from "@/features/auth/components/RegisterForm";

export default function RegisterPage() {
  return (
    <AuthShell
      heading={
        <>
          사업의 다음 성장,
          <br />
          지금 시작해요.
        </>
      }
      lead={
        <>
          계정을 만든 뒤 기업을 등록하면
          <br />
          투자계약증권 발행을 준비할 수 있어요.
        </>
      }
      title="회원가입"
      description="로그인에 사용할 계정 정보를 입력해 주세요."
      footer={
        <>
          이미 계정이 있으신가요?{" "}
          <Link to="/login" className="font-bold text-brand">
            로그인
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
