import { Link } from "react-router-dom";
import { LogoutButton } from "@/features/auth/components/LogoutButton";
import { useCompany } from "@/features/company/hooks/useCompany";

type PortalHeaderProps = { sideOpen: boolean; onToggleSide: () => void };

const DEFAULT_INITIAL = "W";

export function PortalHeader({ sideOpen, onToggleSide }: PortalHeaderProps) {
  const name = useCompany()?.name ?? "";
  const initial = name.replace(/^\(주\)/, "").charAt(0) || DEFAULT_INITIAL;

  return (
    <header className="ap-header">
      <div className="ap-header-in">
        <div className="ap-brandbar">
          <button
            type="button"
            className="ap-toggle"
            onClick={onToggleSide}
            aria-label="사이드바 열기/닫기"
            aria-expanded={sideOpen}
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
          <Link className="lp-logo" to="/" aria-label="우리투자증권">
            <img
              src={`${import.meta.env.BASE_URL}img/logo-woori.png`}
              alt="우리투자증권"
            />
          </Link>
        </div>
        <nav className="ap-nav" aria-label="메인 메뉴">
          <span className="ap-user">
            <i>{initial}</i>
            {name} 대표님 <em>✦</em>
          </span>
          <Link to="/companies">기업 관리·선택</Link>
          <LogoutButton />
        </nav>
      </div>
    </header>
  );
}
