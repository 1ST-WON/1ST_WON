import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError, isNotFound } from "@/shared/api/errors";
import { selectedCompany, type Company } from "./useCompany";

const company = (companyId: string): Company => ({
  companyId,
  name: companyId,
  status: "APPROVED",
});

test("소속 0개면 선택이 없어 등록 화면으로, 1개면 자동 선택, 여러 개면 고르기 전까지 선택이 없다", () => {
  // given
  const [a, b] = [company("A"), company("B")];

  // when
  const results = [
    selectedCompany([], ""),
    selectedCompany([a], ""),
    selectedCompany([a, b], ""),
    selectedCompany([a, b], "B"),
  ];

  // then
  assert.deepEqual(results, [undefined, a, undefined, b]);
});

test("404로 빠진 기업은 하나뿐이어도 자동으로 다시 고르지 않지만 사용자가 직접 고를 수는 있다", () => {
  // given
  const only = company("A");

  // when
  const auto = selectedCompany([only], "", only.companyId);
  const manual = selectedCompany([only], only.companyId, only.companyId);

  // then
  assert.equal(auto, undefined);
  assert.equal(manual, only);
});

test("사업이 없어 오류가 없을 때와 다른 오류는 선택을 지우는 404로 보지 않는다", () => {
  // given
  const others = [
    new ApiError(503, "COMMON-009", "잠시 후 다시 시도해 주세요."),
    new ApiError(404, "BACKEND_BAD_RESPONSE", "응답을 해석하지 못했습니다."),
    undefined,
  ];

  // when
  const results = others.map(isNotFound);

  // then
  assert.deepEqual(results, [false, false, false]);
});
