import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { CompanyContext } from "@/features/company/hooks/useCompany";
import { useProjects } from "@/features/portal/hooks/useProjects";
import { useUploadedDocs } from "@/features/projects/api";
import { DocTable, DocUpload } from "@/features/projects/components/DocUpload";
import NewProjectPage from "@/pages/projects/NewProjectPage";
import { LocationProbe, readLocation } from "@/shared/test/LocationProbe";
import { issuerApi, signInIssuer, signOutIssuer } from "./browser-auth";
import { ApiError, AUTH_REQUIRED } from "./errors";
import { queryClient } from "./session";
import { fakeIssuerServer } from "@/shared/test/fakeIssuerServer";

const WAIT = { timeout: 5000 };
const COMPANY = {
  companyId: "test-company",
  name: "테스트 기업",
  status: "APPROVED" as const,
};

async function switchUser() {
  await act(async () => {
    await signOutIssuer();
    await signInIssuer("userb", "test-password1");
  });
}

test("헤더를 받은 뒤 본문이 늦게 오는 동안 사용자가 바뀌면 이전 응답은 버린다", async (t) => {
  // given
  const body = Promise.withResolvers<void>();
  fakeIssuerServer(t, {
    "GET /companies": () =>
      new Response(
        new ReadableStream({
          async start(controller) {
            await body.promise;
            controller.enqueue(
              new TextEncoder().encode(
                '{"items":[{"companyId":"a","name":"A","status":"APPROVED"}],"page":0,"size":20,"totalCount":1}',
              ),
            );
            controller.close();
          },
        }),
        { headers: { "Content-Type": "application/json" } },
      ),
  });
  await signInIssuer("usera", "test-password1");
  const byA = issuerApi.GET("/api/v1/companies").catch((error) => error);
  await new Promise((resolve) => setTimeout(resolve, 20));

  // when
  await switchUser();
  body.resolve();
  const result = await byA;

  // then
  assert.ok(result instanceof ApiError);
  assert.equal(result.code, AUTH_REQUIRED);
});

function ActiveProjects() {
  useProjects();
  return null;
}

test("사업 등록 성공 콜백이 목록 갱신을 기다리는 동안 사용자가 바뀌면 상세로 이동하지 않는다", async (t) => {
  // given
  let listCalls = 0;
  const refetchStarted = Promise.withResolvers<void>();
  const slowList = Promise.withResolvers<void>();
  const page = { items: [], page: 0, size: 20, totalCount: 0 };
  fakeIssuerServer(t, {
    "GET /projects": async () => {
      listCalls++;
      if (listCalls > 1) {
        refetchStarted.resolve();
        await slowList.promise;
      }
      return Response.json(page);
    },
    "POST /projects": () =>
      Response.json(
        { projectId: "project-a", status: "DRAFT" },
        { status: 201 },
      ),
  });
  await signInIssuer("usera", "test-password1");
  render(
    <QueryClientProvider client={queryClient}>
      <CompanyContext.Provider
        value={{
          companies: [COMPANY],
          selected: COMPANY,
          select: () => undefined,
          forget: () => undefined,
          staleNotice: false,
        }}
      >
        <MemoryRouter initialEntries={["/projects/new"]}>
          <ActiveProjects />
          <Routes>
            <Route path="/projects/new" element={<NewProjectPage />} />
            <Route path="/projects/:pid/overview" element={<p>사업 상세</p>} />
          </Routes>
          <LocationProbe />
        </MemoryRouter>
      </CompanyContext.Provider>
    </QueryClientProvider>,
  );
  await waitFor(() => assert.equal(listCalls, 1), WAIT);
  fireEvent.change(screen.getByLabelText("사업명"), {
    target: { value: "A 사업" },
  });
  fireEvent.change(screen.getByLabelText("사업 내용"), {
    target: { value: "내용" },
  });
  fireEvent.change(screen.getByLabelText("자금 사용 목적"), {
    target: { value: "목적" },
  });
  fireEvent.change(screen.getByLabelText("총사업비"), {
    target: { value: "1000000" },
  });
  fireEvent.click(screen.getByRole("button", { name: "사업 등록" }));
  await refetchStarted.promise;

  // when
  await switchUser();
  slowList.resolve();
  await new Promise((resolve) => setTimeout(resolve, 100));

  // then
  assert.equal(screen.queryByText("사업 상세") !== null, false);
  assert.equal(
    readLocation(screen.getByTestId("location")).pathname,
    "/projects/new",
  );
});

function UploadHarness() {
  const { docs, add } = useUploadedDocs("project-a");
  return (
    <>
      <DocUpload projectId="project-a" onUploaded={add} />
      <DocTable docs={docs} />
    </>
  );
}

test("첨부 업로드 중 사용자가 바뀌면 늦게 온 결과를 첨부 기록과 화면에 남기지 않는다", async (t) => {
  // given
  const received = Promise.withResolvers<void>();
  const respond = Promise.withResolvers<void>();
  fakeIssuerServer(t, {
    "POST /projects/project-a/documents": async () => {
      received.resolve();
      await respond.promise;
      return Response.json(
        {
          documentId: "doc-a",
          documentType: "BUSINESS_PLAN",
          version: 0,
          uploadedAt: "2026-12-06T00:00:00Z",
        },
        { status: 201 },
      );
    },
  });
  await signInIssuer("usera", "test-password1");
  render(
    <QueryClientProvider client={queryClient}>
      <UploadHarness />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText("첨부 파일"), {
    target: {
      files: [new File(["%PDF-1.4"], "a.pdf", { type: "application/pdf" })],
    },
  });
  fireEvent.click(screen.getByText("첨부하기"));
  await received.promise;

  // when
  await switchUser();
  respond.resolve();
  await new Promise((resolve) => setTimeout(resolve, 100));

  // then
  assert.equal(screen.queryByText("이번에 올린 파일") !== null, false);
  assert.deepEqual(
    JSON.parse(sessionStorage.getItem("issuer.docs.project-a") ?? "[]"),
    [],
  );
});
