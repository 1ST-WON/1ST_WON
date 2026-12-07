import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { act, cleanup, render } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { signInIssuer, signOutIssuer } from "@/shared/api/browser-auth";
import { queryClient } from "@/shared/api/session";
import { fakeIssuerServer } from "@/shared/test/fakeIssuerServer";
import { REVIEW_POLL_MS, useRegistrationStatus } from "./useRegistration";

const PENDING = {
  companyId: "test-company",
  name: "테스트 기업",
  status: "PENDING" as const,
};

function Harness() {
  useRegistrationStatus(PENDING);
  return null;
}

// interval만 가짜 타이머로 바꿔 30초를 건너뛴다. 나머지 타이머는 실제로 동작한다.
async function mountPolling(t: TestContext) {
  let calls = 0;
  fakeIssuerServer(t, {
    "GET /companies/test-company/registration": () => {
      calls++;
      return Response.json({
        companyId: PENDING.companyId,
        status: "PENDING",
        reason: null,
        updatedAt: "2026-12-07T00:00:00Z",
      });
    },
  });
  t.after(async () => {
    cleanup();
    queryClient.clear();
    await signOutIssuer();
  });
  await signInIssuer("usera", "test-password1");
  // render 전에 바꿔야 TanStack이 거는 interval이 모두 가짜라 진짜 interval이 남아 프로세스를 붙잡지 않는다.
  t.mock.timers.enable({ apis: ["setInterval"] });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <Harness />
    </QueryClientProvider>,
  );
  await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
  return { view, calls: () => calls };
}

async function tick(t: TestContext, ms: number) {
  await act(async () => {
    t.mock.timers.tick(ms);
    await new Promise((resolve) => setImmediate(resolve));
  });
}

test("승인 대기 중에는 30초마다 검토 결과를 다시 확인한다", async (t) => {
  // given
  const { calls } = await mountPolling(t);
  const before = calls();

  // when
  await tick(t, REVIEW_POLL_MS);

  // then
  assert.ok(calls() > before);
});

test("화면을 떠나면 자동 확인을 멈춘다", async (t) => {
  // given
  const { view, calls } = await mountPolling(t);

  // when
  view.unmount();
  const before = calls();
  await tick(t, REVIEW_POLL_MS * 3);

  // then
  assert.equal(calls(), before);
});

test("사용자가 바뀌면 자동 확인을 멈춘다", async (t) => {
  // given
  const { calls } = await mountPolling(t);

  // when
  await act(async () => {
    await signOutIssuer();
    await signInIssuer("userb", "test-password1");
  });
  const before = calls();
  await tick(t, REVIEW_POLL_MS * 3);

  // then
  assert.equal(calls(), before);
});

test("탭이 숨겨지면 자동 확인을 멈춘다", async (t) => {
  // given
  const { calls } = await mountPolling(t);
  const state = Object.getOwnPropertyDescriptor(
    Document.prototype,
    "visibilityState",
  );
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => "hidden",
  });
  t.after(() => {
    delete (document as { visibilityState?: unknown }).visibilityState;
    if (state)
      Object.defineProperty(Document.prototype, "visibilityState", state);
  });

  // when
  document.dispatchEvent(new document.defaultView!.Event("visibilitychange"));
  const before = calls();
  await tick(t, REVIEW_POLL_MS * 3);

  // then
  assert.equal(calls(), before);
});
