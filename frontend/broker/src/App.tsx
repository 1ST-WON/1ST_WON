import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router-dom";
import LoginPage from "./app/login/page";
import WelcomePage from "./app/welcome/page";
import PortalLayout from "./app/(portal)/layout";
import {
  restoreBrokerAccess,
  subscribeToBrokerAccess,
} from "./shared/api/browser-auth";
import { MissingRecordContent } from "./shared/ui/asyncView";
import OfferingNotFound from "./app/(portal)/offerings/[id]/not-found";
import ProductNotFound from "./app/(portal)/products/[id]/not-found";
import SubscriptionNotFound from "./app/(portal)/subscriptions/[id]/not-found";

const missingRecords: Record<string, ReactNode> = {
  offerings: <OfferingNotFound />,
  products: <ProductNotFound />,
  subscriptions: <SubscriptionNotFound />,
};
const screens: {
  path: string;
  title: string;
  View: ComponentType<{
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
  }>;
}[] = [
  {
    path: "allocations",
    View: lazy(() => import("./app/(portal)/allocations/page")),
    title: "배정 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "applications",
    View: lazy(() => import("./app/(portal)/applications/page")),
    title: "사업 심사 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "chain-operations",
    View: lazy(() => import("./app/(portal)/chain-operations/page")),
    title: "체인 작업 이력 | 우리투자증권 현업 포털",
  },
  {
    path: "chain-securities",
    View: lazy(() => import("./app/(portal)/chain-securities/page")),
    title: "종목·컨트랙트 등록 | 우리투자증권 현업 포털",
  },
  {
    path: "closures",
    View: lazy(() => import("./app/(portal)/closures/page")),
    title: "사업 종료 및 권리 소멸 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "companies",
    View: lazy(() => import("./app/(portal)/companies/page")),
    title: "기업 승인 | 우리투자증권 현업 포털",
  },
  {
    path: "contracts",
    View: lazy(() => import("./app/(portal)/contracts/page")),
    title: "투자계약 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "dashboard",
    View: lazy(() => import("./app/(portal)/dashboard/page")),
    title: "업무 현황 | 우리투자증권 현업 포털",
  },
  {
    path: "distribution-payouts",
    View: lazy(() => import("./app/(portal)/distribution-payouts/page")),
    title: "분배금 지급 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "distribution-settlements",
    View: lazy(() => import("./app/(portal)/distribution-settlements/page")),
    title: "이익분배 정산 내역 | 우리투자증권 현업 포털",
  },
  {
    path: "filings",
    View: lazy(() => import("./app/(portal)/filings/page")),
    title: "증권신고 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "investor-onboarding",
    View: lazy(() => import("./app/(portal)/investor-onboarding/page")),
    title: "투자자 검증·지갑·신원 | 우리투자증권 현업 포털",
  },
  {
    path: "issuance-requests",
    View: lazy(() => import("./app/(portal)/issuance-requests/page")),
    title: "발행 신청 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "ledger-issues",
    View: lazy(() => import("./app/(portal)/ledger-issues/page")),
    title: "원장 실패·불일치 및 재처리 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "listings",
    View: lazy(() => import("./app/(portal)/listings/page")),
    title: "거래지원 및 종목 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "notices",
    View: lazy(() => import("./app/(portal)/notices/page")),
    title: "공지사항 | 우리투자증권 현업 포털",
  },
  {
    path: "offerings/:id/issuance",
    View: lazy(() => import("./app/(portal)/offerings/[id]/issuance/page")),
    title: "발행 요청 | 우리투자증권 현업 포털",
  },
  {
    path: "offerings/:id",
    View: lazy(() => import("./app/(portal)/offerings/[id]/page")),
    title: "증권신고서 | 우리투자증권 현업 포털",
  },
  {
    path: "offerings/:id/prospectus",
    View: lazy(() => import("./app/(portal)/offerings/[id]/prospectus/page")),
    title: "투자설명서 | 우리투자증권 현업 포털",
  },
  {
    path: "offerings/:id/publication",
    View: lazy(() => import("./app/(portal)/offerings/[id]/publication/page")),
    title: "상품 공개 | 우리투자증권 현업 포털",
  },
  {
    path: "offerings/:id/registration",
    View: lazy(() => import("./app/(portal)/offerings/[id]/registration/page")),
    title: "전자등록·보유 반영 | 우리투자증권 현업 포털",
  },
  {
    path: "offerings",
    View: lazy(() => import("./app/(portal)/offerings/page")),
    title: "공모상품 공개 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "orders",
    View: lazy(() => import("./app/(portal)/orders/page")),
    title: "주문 체결 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "payment-refunds",
    View: lazy(() => import("./app/(portal)/payment-refunds/page")),
    title: "납입·환불 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "payouts",
    View: lazy(() => import("./app/(portal)/payouts/page")),
    title: "조달금 지급 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "performances",
    View: lazy(() => import("./app/(portal)/performances/page")),
    title: "사업 실적 및 분배금 산정 | 우리투자증권 현업 포털",
  },
  {
    path: "products/:id/limit",
    View: lazy(() => import("./app/(portal)/products/[id]/limit/page")),
    title: "청약한도 | 우리투자증권 현업 포털",
  },
  {
    path: "products/:id",
    View: lazy(() => import("./app/(portal)/products/[id]/page")),
    title: "발행 조건 | 우리투자증권 현업 포털",
  },
  {
    path: "products/:id/structure",
    View: lazy(() => import("./app/(portal)/products/[id]/structure/page")),
    title: "공동사업 구조 | 우리투자증권 현업 포털",
  },
  {
    path: "products",
    View: lazy(() => import("./app/(portal)/products/page")),
    title: "발행·공모 조건 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "registrations",
    View: lazy(() => import("./app/(portal)/registrations/page")),
    title: "전자등록 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "rights-transfers",
    View: lazy(() => import("./app/(portal)/rights-transfers/page")),
    title: "권리이전 및 거래 대사 | 우리투자증권 현업 포털",
  },
  {
    path: "securities",
    View: lazy(() => import("./app/(portal)/securities/page")),
    title: "발행증권 및 권리자 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "subscriptions/:id/allocation",
    View: lazy(
      () => import("./app/(portal)/subscriptions/[id]/allocation/page"),
    ),
    title: "배정 | 우리투자증권 현업 포털",
  },
  {
    path: "subscriptions/:id",
    View: lazy(() => import("./app/(portal)/subscriptions/[id]/page")),
    title: "청약 현황 | 우리투자증권 현업 포털",
  },
  {
    path: "subscriptions/:id/refunds",
    View: lazy(() => import("./app/(portal)/subscriptions/[id]/refunds/page")),
    title: "증거금 환불 | 우리투자증권 현업 포털",
  },
  {
    path: "subscriptions",
    View: lazy(() => import("./app/(portal)/subscriptions/page")),
    title: "청약 현황 및 마감 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "system-status",
    View: lazy(() => import("./app/(portal)/system-status/page")),
    title: "시스템 안내 | 우리투자증권 현업 포털",
  },
  {
    path: "todos",
    View: lazy(() => import("./app/(portal)/todos/page")),
    title: "업무 To-Do | 우리투자증권 현업 포털",
  },
  {
    path: "token-issuance",
    View: lazy(() => import("./app/(portal)/token-issuance/page")),
    title: "토큰 발행 관리 | 우리투자증권 현업 포털",
  },
  {
    path: "trade-payments",
    View: lazy(() => import("./app/(portal)/trade-payments/page")),
    title: "거래대금·수수료 결제 관리 | 우리투자증권 현업 포털",
  },
];

function Page({
  title = "우리투자증권 현업 포털",
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = title;
  }, [title]);
  return children;
}

function decodeRecordId(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function LegacyLink({ target, suffix }: { target: string; suffix: string }) {
  const { id = "" } = useParams();
  return (
    <Navigate to={`${target}?id=${encodeURIComponent(id)}${suffix}`} replace />
  );
}

export default function App() {
  const { pathname, search, hash, state } = useLocation();
  const [signedIn, setSignedIn] = useState<boolean>();
  const [sessionError, setSessionError] = useState(false);

  useEffect(() => {
    let disposed = false;
    const unsubscribe = subscribeToBrokerAccess(setSignedIn);
    restoreBrokerAccess()
      .then((authenticated) => {
        if (disposed) return;
        setSessionError(false);
        setSignedIn(authenticated);
      })
      .catch(() => {
        if (!disposed) setSessionError(true);
      });
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!hash) {
      if (!state?.preserveScroll) window.scrollTo(0, 0);
    } else {
      const targetId = hash.slice(1);
      const observer = new MutationObserver(scrollToTarget);
      function scrollToTarget() {
        const target = document.getElementById(targetId);
        if (target) {
          target.scrollIntoView();
          observer.disconnect();
        }
      }
      observer.observe(document.body, { childList: true, subtree: true });
      scrollToTarget();
      return () => observer.disconnect();
    }
  }, [pathname, search, hash, state]);

  const idParams = useMemo(
    () =>
      Promise.resolve({
        id: decodeRecordId(pathname.split("/").filter(Boolean)[1] ?? ""),
      }),
    [pathname],
  );
  const queryParams = useMemo(() => {
    const params = new URLSearchParams(search);
    const result: Record<string, string | string[]> = {};
    for (const key of new Set(params.keys())) {
      const values = params.getAll(key);
      Object.defineProperty(result, key, {
        value: values.length === 1 ? values[0] : values,
        enumerable: true,
      });
    }
    return Promise.resolve(result);
  }, [search]);

  if (sessionError)
    return <p role="alert">세션을 확인하지 못했습니다. 새로고침해 주세요.</p>;
  if (signedIn === undefined) return <p role="status">불러오는 중…</p>;
  if (!signedIn && pathname === "/")
    return (
      <Page>
        <WelcomePage />
      </Page>
    );
  if (!signedIn && pathname === "/welcome")
    return (
      <Page>
        <WelcomePage />
      </Page>
    );
  if (!signedIn && pathname === "/login")
    return (
      <Page title="직원 로그인 | 우리투자증권 현업 포털">
        <LoginPage />
      </Page>
    );
  if (!signedIn) {
    const guide = new URLSearchParams(search).get("guide");
    const guided =
      (pathname === "/offerings" && guide === "wo101") ||
      (pathname === "/distribution-payouts" && guide === "wo404");
    return (
      <Navigate
        to="/login"
        replace
        state={guided ? { guideReturn: pathname + search } : undefined}
      />
    );
  }
  if (pathname === "/" || pathname === "/welcome" || pathname === "/login") {
    const target = state?.guideReturn;
    return (
      <Navigate
        to={
          pathname === "/login" &&
          typeof target === "string" &&
          /^\/(offerings|distribution-payouts)\?/.test(target)
            ? target
            : "/dashboard"
        }
        replace
      />
    );
  }

  return (
    <Routes>
      <Route
        element={
          <PortalLayout>
            <Outlet />
          </PortalLayout>
        }
      >
        <Route
          path="companies/:id"
          element={<LegacyLink target="/companies" suffix="" />}
        />
        <Route
          path="applications/:id"
          element={<LegacyLink target="/applications" suffix="" />}
        />
        <Route
          path="applications/:id/checklist"
          element={<LegacyLink target="/applications" suffix="&tab=review" />}
        />
        <Route
          path="applications/:id/ip-valuation"
          element={
            <LegacyLink target="/applications" suffix="&tab=valuation" />
          }
        />
        {screens.map(({ path, View, title }) => (
          <Route
            key={path}
            path={path}
            element={
              <Page title={title}>
                <Suspense fallback={<p role="status">불러오는 중…</p>}>
                  <MissingRecordContent.Provider
                    value={missingRecords[path.split("/")[0]]}
                  >
                    <View params={idParams} searchParams={queryParams} />
                  </MissingRecordContent.Provider>
                </Suspense>
              </Page>
            }
          />
        ))}
        <Route
          path="*"
          element={<p role="alert">페이지를 찾을 수 없습니다.</p>}
        />
      </Route>
    </Routes>
  );
}
