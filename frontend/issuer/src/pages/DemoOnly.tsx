import { Outlet } from "react-router-dom";
import { isMockMode } from "@/shared/config/env";
import PendingPage from "./PendingPage";

// 예시 사업 화면은 시연(mock) 모드에서만 연다.
export default function DemoOnly() {
  return isMockMode ? <Outlet /> : <PendingPage />;
}
