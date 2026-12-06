import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { GuestOnly, RequireAuth } from "@/features/auth/components/RouteGuards";
import CustodyPage from "./pages/demo/CustodyPage";
import DemoOnly from "./pages/DemoOnly";
import LiveDashboardPage from "./pages/demo/LiveDashboardPage";
import LiveInfoPage from "./pages/demo/LiveInfoPage";
import LiveMarketPage from "./pages/demo/LiveMarketPage";
import LiveWaitPage from "./pages/demo/LiveWaitPage";
import PilotHistoryPage from "./pages/demo/PilotHistoryPage";
import PilotPayoutPage from "./pages/demo/PilotPayoutPage";
import PilotProfitPage from "./pages/demo/PilotProfitPage";
import PilotRecordPage from "./pages/demo/PilotRecordPage";
import PilotReportPage from "./pages/demo/PilotReportPage";
import CompaniesPage from "./pages/CompaniesPage";
import { CompanyGate } from "./features/company/CompanyGate";
import AppLayout from "./pages/AppLayout";
import Home from "./pages/Home";
import NoticesPage from "./pages/NoticesPage";
import PendingPage from "./pages/PendingPage";
import NewProjectPage from "./pages/projects/NewProjectPage";
import ProjectDetailPage from "./pages/projects/ProjectDetailPage";
import ProjectsPage from "./pages/projects/ProjectsPage";
import SupportPage from "./pages/SupportPage";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";

function PrepRedirect() {
  const { pid = "" } = useParams();
  return <Navigate to={`/projects/${pid}/overview`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/welcome" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<RegisterPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        {/* 시연 화면은 기업 선택과 무관하다. 기업이 없거나 기업 목록 조회가 실패해도 로그인한 mock 계정이면 연다. */}
        <Route element={<AppLayout />}>
          <Route element={<DemoOnly />}>
            <Route path="live/home" element={<LiveDashboardPage />} />
            <Route path="live/charge" element={<LiveMarketPage />} />
            <Route path="live/info" element={<LiveInfoPage />} />
            <Route path="live/status" element={<CustodyPage kind="live" />} />
            <Route
              path="live/report"
              element={<LiveWaitPage kind="report" />}
            />
            <Route
              path="live/profit"
              element={<LiveWaitPage kind="profit" />}
            />
            <Route
              path="live/payout"
              element={<LiveWaitPage kind="payout" />}
            />
            <Route
              path="live/closure"
              element={<LiveWaitPage kind="closure" />}
            />
            <Route path="history/pilot" element={<PilotHistoryPage />} />
            <Route path="history/pilot/record" element={<PilotRecordPage />} />
            <Route
              path="history/pilot/custody"
              element={<CustodyPage kind="pilot" />}
            />
            <Route path="history/pilot/report" element={<PilotReportPage />} />
            <Route path="history/pilot/profit" element={<PilotProfitPage />} />
            <Route path="history/pilot/payout" element={<PilotPayoutPage />} />
          </Route>
        </Route>
        <Route
          element={
            <CompanyGate>
              <AppLayout />
            </CompanyGate>
          }
        >
          <Route path="companies" element={<CompaniesPage />} />
          <Route index element={<Home />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/new" element={<NewProjectPage />} />
          <Route path="projects/:pid/:tab?" element={<ProjectDetailPage />} />
          <Route path="prep/:pid" element={<PrepRedirect />} />
          <Route path="notices/:id?" element={<NoticesPage />} />
          <Route path="support" element={<SupportPage />} />
          <Route path="*" element={<PendingPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
