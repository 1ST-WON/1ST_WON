import { useOutletContext } from "react-router-dom";
import AccountStatus from "@/features/account/components/AccountStatus";
import MyAssets from "@/features/account/components/MyAssets";
import { useAuth } from "@/features/auth/hooks/useAuth";
import type { MtsOutletContext } from "@/shared/components/MtsLayout";

export default function AssetsPage() {
  const { signedIn, sessionNotice } = useAuth();
  const { navigate } = useOutletContext<MtsOutletContext>();

  if (signedIn) {
    return (
      <AccountStatus>
        <MyAssets />
      </AccountStatus>
    );
  }

  return (
    <main className="asset-page">
      <h1>내 자산</h1>
      <p role="status">
        {sessionNotice || "로그인하고 증권계좌를 확인해 주세요."}
      </p>
      <button className="auth-primary" onClick={() => navigate("auth")}>
        로그인하기
      </button>
    </main>
  );
}
