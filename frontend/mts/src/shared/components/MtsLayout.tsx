import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import LoginMethods from "@/features/auth/components/LoginMethods";
import LoginWelcome from "@/features/auth/components/LoginWelcome";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { BottomNav, Header } from "./MtsNavigation";
import Splash from "./Splash";

export type MtsOutletContext = {
  navigate: (page: string) => void;
  notify: (message: string) => void;
};

const pageLabels: Partial<Record<string, string>> = {
  activity: "내 활동",
};

const catalogRoutes: Partial<Record<string, string>> = {
  discover: "/discover",
  market: "/market",
  stocks: "/stocks",
  overseas: "/overseas",
  menu: "/menu",
  guide: "/guide",
  issuers: "/issuers",
  tokens: "/tokens",
  tokenlist: "/tokenlist",
  products: "/products",
  favorites: "/favorites",
  assets: "/assets",
  orders: "/orders",
  payouts: "/payouts",
  subscriptions: "/subscriptions",
};

export default function MtsLayout() {
  const routerNavigate = useNavigate();
  const { pathname } = useLocation();
  const { signedIn } = useAuth();
  const content = useRef<HTMLDivElement>(null);
  const lastHome = useRef("my");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [toast, setToast] = useState("");
  const [login, setLogin] = useState<"welcome" | "methods" | null>(null);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  useEffect(() => {
    content.current?.scrollTo({ top: 0 });
    if (pathname === "/" || pathname === "/issuers") {
      lastHome.current = pathname === "/" ? "my" : "issuers";
    }
  }, [pathname]);

  function notify(message: string) {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(""), 2400);
  }

  function openHome() {
    void routerNavigate("/");
    content.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function navigate(page: string) {
    const route = catalogRoutes[page];
    if (page === "my") {
      openHome();
    } else if (page === "auth") {
      if (signedIn) openAuthScreen("password");
      else setLogin("welcome");
    } else if (page === "samsung") {
      void routerNavigate("/stock/005930", { state: { fromStockPage: true } });
    } else if (route) {
      if (pathname === route) {
        content.current?.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        void routerNavigate(route);
      }
    } else if (page.startsWith("subscriptions/")) {
      void routerNavigate(`/${page}`);
    } else {
      notify(`${pageLabels[page] ?? page} 화면은 준비 중이에요.`);
    }
  }

  function goTab(page: string) {
    navigate(page === "my" ? lastHome.current : page);
  }

  const favoritePage = pathname === "/favorites";
  const subscriptionHistory = pathname.startsWith("/subscriptions/history/");
  const accountPage =
    subscriptionHistory ||
    ["/assets", "/orders", "/payouts"].includes(pathname);
  const subscriptionDetail =
    pathname.startsWith("/subscriptions/") && !subscriptionHistory;
  const authPage = pathname === "/auth";
  const stockDetail = pathname === "/stock/005930";
  const wideContent = authPage || stockDetail;
  const hub = pathname === "/products" || pathname === "/market";
  const tokenPage =
    ["/issuers", "/tokens", "/tokenlist", "/subscriptions"].includes(
      pathname,
    ) || pathname.startsWith("/products/");

  const headerPage =
    pathname === "/discover"
      ? "discover"
      : ["/market", "/stocks", "/overseas"].includes(pathname)
        ? "market"
        : tokenPage || pathname === "/products" || pathname === "/guide"
          ? "products"
          : "my";

  function openAuthScreen(method: string) {
    setLogin(null);
    void routerNavigate(
      { pathname: "/auth", search: new URLSearchParams({ method }).toString() },
      { state: { fromMts: true } },
    );
  }

  return (
    <div className="device-stage">
      <div className="phone-frame">
        <span className="phone-side-key phone-volume-key" aria-hidden="true" />
        <span className="phone-side-key phone-power-key" aria-hidden="true" />
        <div className={`app-shell${hub ? " hub-shell" : ""}`}>
          <Splash />
          <a
            href="#main-content"
            className="skip-link"
            onClick={(event) => {
              event.preventDefault();
              content.current?.focus();
            }}
          >
            본문 바로가기
          </a>
          {!subscriptionDetail && !wideContent && (
            <Header
              page={headerPage}
              bare={favoritePage || accountPage}
              navigate={navigate}
              notify={notify}
              onLogo={openHome}
            />
          )}
          <div
            className={`page-scroll${wideContent ? " screen-fill" : ""}`}
            id="main-content"
            ref={content}
            tabIndex={-1}
          >
            <Outlet context={{ navigate, notify } satisfies MtsOutletContext} />
          </div>
          {!subscriptionDetail && !authPage && (
            <BottomNav
              navigate={goTab}
              active={
                pathname === "/menu"
                  ? "메뉴"
                  : accountPage
                    ? "국내잔고"
                    : favoritePage
                      ? "관심종목"
                      : tokenPage
                        ? "투자계약증권"
                        : "홈"
              }
            />
          )}
          {login === "welcome" && (
            <LoginWelcome
              notify={notify}
              onClose={() => setLogin(null)}
              onLogin={() => setLogin("methods")}
              onSignup={() => openAuthScreen("signup")}
            />
          )}
          {login === "methods" && (
            <LoginMethods
              onClose={() => setLogin(null)}
              onChoose={openAuthScreen}
            />
          )}
          <div
            className={`toast ${toast ? "visible" : ""}`}
            role="status"
            aria-live="polite"
          >
            {toast}
          </div>
        </div>
      </div>
    </div>
  );
}
