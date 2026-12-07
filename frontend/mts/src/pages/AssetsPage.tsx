import { useNavigate } from "react-router-dom";
import AccountStatus from "@/features/account/components/AccountStatus";
import MyAssets from "@/features/account/components/MyAssets";
import LoginGate from "@/features/auth/components/LoginGate";
import { useAuth } from "@/features/auth/hooks/useAuth";

export default function AssetsPage() {
  const { signedIn, sessionNotice } = useAuth();
  const navigate = useNavigate();

  if (signedIn) {
    return (
      <AccountStatus>
        <MyAssets />
      </AccountStatus>
    );
  }

  return (
    <LoginGate
      title="내 자산을 확인해 보세요"
      text="로그인하면 예수금과 보유 토큰, 청약 내역을 한눈에 볼 수 있어요."
      perks={[
        ["wallet", "주문 가능 금액과 청약 증거금"],
        ["token", "보유 중인 투자계약증권"],
        ["chevron", "주문·체결 내역"],
      ]}
      notice={sessionNotice}
      onLogin={() => void navigate("/auth", { state: { fromMts: true } })}
    />
  );
}
