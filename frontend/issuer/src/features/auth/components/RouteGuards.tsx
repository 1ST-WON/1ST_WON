import { Navigate, Outlet, useLocation, type Location } from "react-router-dom";
import {
  useIssuerAccess,
  useIssuerAccessState,
} from "../hooks/useIssuerAccess";

// 새로고침 직후 refresh로 로그인을 되살리는 동안에는 어느 쪽으로도 보내지 않는다. 지금 주소를 지키려는 것이다.
function Restoring() {
  return <p role="status">로그인 상태를 확인하고 있어요.</p>;
}

export function RequireAuth() {
  const access = useIssuerAccessState();
  const location = useLocation();
  if (access === "active") return <Outlet />;
  if (access === "restoring") return <Restoring />;
  // 첫 화면(/)은 로그인 전 메인으로, 그 밖의 화면은 로그인으로 보낸다.
  if (location.pathname === "/") return <Navigate to="/welcome" replace />;
  // 로그아웃·만료 뒤에는 다음 사용자가 이전 사용자의 화면으로 돌아가지 않게 원래 경로를 버린다.
  if (access === "ended") return <Navigate to="/login" replace />;
  return <Navigate to="/login" replace state={{ from: location }} />;
}

// 로그인 성공 직후 이 가드가 원래 가려던 화면으로 돌려보낸다.
export function GuestOnly() {
  const authenticated = useIssuerAccess();
  const restoring = useIssuerAccessState() === "restoring";
  const location = useLocation();
  const from = (location.state as { from?: Location } | null)?.from;
  if (
    location.pathname === "/welcome" &&
    new URLSearchParams(location.search).get("guide") === "reviewer"
  )
    return <Outlet />;
  if (authenticated) return <Navigate to={from ?? "/"} replace />;
  return restoring ? <Restoring /> : <Outlet />;
}
