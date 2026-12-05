import { Navigate, Outlet, useLocation, type Location } from "react-router-dom";
import { useIssuerAccess } from "../hooks/useIssuerAccess";

export function RequireAuth() {
  const authenticated = useIssuerAccess();
  const location = useLocation();
  if (authenticated) return <Outlet />;
  // 첫 화면(/)은 로그인 전 메인으로, 그 밖의 화면은 로그인으로 보낸다.
  if (location.pathname === "/") return <Navigate to="/welcome" replace />;
  return <Navigate to="/login" replace state={{ from: location }} />;
}

// 로그인 성공 직후 이 가드가 원래 가려던 화면으로 돌려보낸다.
export function GuestOnly() {
  const authenticated = useIssuerAccess();
  const from = (useLocation().state as { from?: Location } | null)?.from;
  return authenticated ? <Navigate to={from ?? "/"} replace /> : <Outlet />;
}
