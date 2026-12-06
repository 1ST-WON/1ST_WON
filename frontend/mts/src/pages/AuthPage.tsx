import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AuthScreen from "@/features/auth/components/AuthScreen";
import type { AuthMethod } from "@/features/auth/components/AuthScreen";

function authMethod(value: string | null): AuthMethod {
  if (
    value === "passkey" ||
    value === "simple" ||
    value === "signup" ||
    value === "register-simple"
  )
    return value;
  return "password";
}

export default function AuthPage() {
  const router = useNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const method = authMethod(params.get("method"));

  const close = () => {
    if (state?.fromMts === true) void router(-1);
    else void router("/", { replace: true });
  };

  return (
    <AuthScreen
      key={method}
      initialMethod={method}
      onBack={close}
      onDone={close}
      onStartInvesting={() => void router("/issuers", { replace: true })}
    />
  );
}
