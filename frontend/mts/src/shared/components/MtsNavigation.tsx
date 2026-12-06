import { Icon } from "./Icon";

export function StatusBar({ page }: { page: string }) {
  return (
    <div className="status-bar" aria-hidden="true">
      <span>
        SKT{" "}
        <strong>
          {page === "my" ? "10:50" : page === "samsung" ? "11:29" : "11:21"}
        </strong>
      </span>
      <div className="status-indicators">
        <Icon name="wifi" size={19} />
        <span className="cell-signal">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="battery">
          {page === "my" ? "23" : page === "samsung" ? "19" : "21"}
        </span>
      </div>
    </div>
  );
}

export function BrandLogo({ onClick }: { onClick?: () => void }) {
  const logo = (
    <img src={`${import.meta.env.BASE_URL}images/1stwon-logo.svg`} alt="" />
  );
  return (
    <div className="brand-logo">
      {onClick ? (
        <button
          className="brand-home"
          aria-label="1st WON MY 홈으로 이동"
          onClick={onClick}
        >
          {logo}
        </button>
      ) : (
        logo
      )}
    </div>
  );
}

export function Header({
  page,
  navigate,
  notify,
  onLogo,
  bare = false,
}: {
  page: string;
  navigate: (page: string) => void;
  notify: (message: string) => void;
  onLogo: () => void;
  bare?: boolean;
}) {
  if (bare)
    return (
      <header className="app-header">
        <StatusBar page={page} />
      </header>
    );
  return (
    <header className="app-header">
      <StatusBar page={page} />
      <BrandLogo onClick={onLogo} />
      <div className="top-bar">
        <nav className="primary-tabs" aria-label="주요 메뉴">
          {[
            ["my", "MY"],
            ["discover", "발견"],
            ["market", "시장"],
            ["products", "상품"],
          ].map(([id, label]) => (
            <button
              key={id}
              className={page === id ? "active" : ""}
              aria-current={page === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <button
            className="icon-button"
            aria-label="검색"
            onClick={() => navigate("menu")}
          >
            <Icon name="search" size={28} />
          </button>
          <button
            className="icon-button"
            aria-label="알림"
            onClick={() => notify("새로운 알림이 없어요.")}
          >
            <Icon name="bell" size={29} />
          </button>
        </div>
      </div>
    </header>
  );
}

export function BottomNav({
  navigate,
  active = "홈",
}: {
  navigate: (page: string) => void;
  active?: string;
}) {
  const items = [
    ["home", "홈", "my"],
    ["heart", "관심종목", "favorites"],
    ["token", "투자계약증권", "issuers"],
    ["wallet", "국내잔고", "assets"],
    ["grid", "메뉴", "menu"],
  ] as const;
  return (
    <footer className="bottom-bar">
      <nav className="bottom-nav" aria-label="하단 메뉴">
        {items.map(([icon, label, path]) => (
          <button
            key={label}
            className={`bottom-item ${label === active ? "active" : ""}`}
            aria-current={label === active ? "page" : undefined}
            onClick={() => navigate(path)}
          >
            <Icon name={icon} size={27} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="gesture-area" aria-hidden="true">
        <span />
      </div>
    </footer>
  );
}
