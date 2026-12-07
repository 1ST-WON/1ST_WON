import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { RequireAuth } from "@/features/auth/components/RouteGuards";
import CompaniesPage from "@/pages/CompaniesPage";
import ProjectsPage from "@/pages/projects/ProjectsPage";
import { mockFetch } from "@/shared/api/mock-auth";
import { decideMockCompany, leaveMockCompany } from "@/shared/api/mock-issuer";
import {
  issuerApi,
  registerIssuer,
  signInIssuer,
} from "@/shared/api/browser-auth";
import { queryClient } from "@/shared/api/session";
import { LocationProbe, readLocation } from "@/shared/test/LocationProbe";
import { CompanyGate } from "./CompanyGate";

const WAIT = { timeout: 8000 };
const STALE_NOTICE = /더 이상 접근할 수 없어요/;

// 가짜 Issuer 서버(mock)에 가입·로그인하고 기업 하나를 만들어 원하는 승인 상태로 둔다.
async function signInWithCompany(
  t: TestContext,
  loginId: string,
  status: "APPROVED" | "REJECTED",
  reason?: string,
) {
  t.mock.method(globalThis, "fetch", (request: Request) => mockFetch(request));
  t.after(() => {
    cleanup();
    queryClient.clear();
  });
  await registerIssuer(loginId, "testpass1a");
  await signInIssuer(loginId, "testpass1a");
  const { data } = await issuerApi.POST("/api/v1/companies", {
    params: { header: { "Idempotency-Key": crypto.randomUUID() } },
    body: {
      name: `${loginId} 기업`,
      businessNumber: "1234567890",
      representativeName: "홍길동",
      managerName: "김담당",
      managerPhone: "010-1234-5678",
    },
  });
  decideMockCompany(data!.companyId, status, reason);
  return data!.companyId;
}

function renderPortal(path: string) {
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<RequireAuth />}>
            <Route
              element={
                <CompanyGate>
                  <Outlet />
                </CompanyGate>
              }
            >
              <Route path="companies" element={<CompaniesPage />} />
              <Route index element={<ProjectsPage />} />
              <Route path="projects" element={<ProjectsPage />} />
            </Route>
          </Route>
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return () => readLocation(screen.getByTestId("location"));
}

test("사업 목록이 선택 기업 404를 받으면 선택을 지우고 기업 선택으로 보내며, 목록을 새로 받은 뒤 직접 고를 수 있다", async (t) => {
  // given
  const companyId = await signInWithCompany(t, "testrecova", "APPROVED");
  const location = renderPortal("/projects");
  await waitFor(() => screen.getByText("등록한 사업이 없어요"), WAIT);

  // when
  const rejoin = leaveMockCompany(companyId);
  await act(() => queryClient.invalidateQueries({ queryKey: ["projects"] }));
  await waitFor(() => screen.getByText(STALE_NOTICE), WAIT);
  const afterRecovery = location().pathname;
  rejoin();
  await act(() => queryClient.invalidateQueries({ queryKey: ["companies"] }));
  const choose = await screen.findByText("testrecova 기업 선택", {}, WAIT);
  const autoSelected = screen.queryByText(/승인 상태/) !== null;
  fireEvent.click(choose);

  // then
  assert.equal(afterRecovery, "/companies");
  assert.equal(autoSelected, false);
  await waitFor(() => assert.equal(location().pathname, "/"), WAIT);
  await waitFor(() => screen.getByText("등록한 사업이 없어요"), WAIT);
});

test("승인 상태 조회가 선택 기업 404를 받으면 같은 복구를 한다", async (t) => {
  // given
  const companyId = await signInWithCompany(t, "testrecovb", "APPROVED");
  renderPortal("/companies");
  await waitFor(() => screen.getByText("testrecovb 기업 승인 상태"), WAIT);

  // when
  leaveMockCompany(companyId);
  fireEvent.click(screen.getByText("승인 상태 확인"));

  // then
  await waitFor(() => screen.getByText(STALE_NOTICE), WAIT);
  await waitFor(
    () => assert.equal(screen.queryByText(/승인 상태/) !== null, false),
    WAIT,
  );
});

test("증빙 업로드가 선택 기업 404를 받으면 같은 복구를 한다", async (t) => {
  // given
  const companyId = await signInWithCompany(t, "testrecovc", "APPROVED");
  renderPortal("/companies");
  const input = await screen.findByLabelText("첨부 파일", {}, WAIT);
  fireEvent.change(input, {
    target: {
      files: [new File(["%PDF-1.4"], "a.pdf", { type: "application/pdf" })],
    },
  });

  // when
  leaveMockCompany(companyId);
  fireEvent.click(screen.getByText("첨부하기"));

  // then
  await waitFor(() => screen.getByText(STALE_NOTICE), WAIT);
});

test("반려 사유와 재신청 버튼을 보여 주고 재신청 202는 접수로 표시한다", async (t) => {
  // given
  await signInWithCompany(
    t,
    "testrecovd",
    "REJECTED",
    "사업자등록증이 흐립니다.",
  );
  renderPortal("/companies");
  const retry = await screen.findByText("정보 수정 후 다시 신청", {}, WAIT);
  const reason = screen.getByText(/사업자등록증이 흐립니다/).textContent;

  // when
  fireEvent.click(retry);

  // then
  assert.match(reason ?? "", /반려/);
  await waitFor(() => screen.getByText("재신청을 접수했어요."), WAIT);
  await waitFor(() => screen.getByText(/승인 대기/), WAIT);
});

test("승인 재신청이 선택 기업 404를 받으면 같은 복구를 한다", async (t) => {
  // given
  const companyId = await signInWithCompany(
    t,
    "testrecove",
    "REJECTED",
    "흐림",
  );
  renderPortal("/companies");
  const retry = await screen.findByText("정보 수정 후 다시 신청", {}, WAIT);

  // when
  leaveMockCompany(companyId);
  fireEvent.click(retry);

  // then
  await waitFor(() => screen.getByText(STALE_NOTICE), WAIT);
});
