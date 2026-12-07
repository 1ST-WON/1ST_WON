import assert from "node:assert/strict";
import { test } from "node:test";
import { isNotFound, toApiError } from "./errors";

test("서버 문구에 없는 안내(가입 ID 중복·멱등 키 충돌)만 detail 뒤에 덧붙인다", () => {
  // given
  const cases = [
    [409, "AUTH-006", "다른 아이디"],
    [409, "COMMON-006", "중복 요청 키"],
  ] as const;

  // when
  const errors = cases.map(([status, code]) =>
    toApiError(new Response(null, { status }), {
      code,
      detail: "서버 설명",
    }),
  );

  // then
  errors.forEach((error, index) => {
    const [status, code, guidance] = cases[index];
    assert.equal(error.status, status);
    assert.equal(error.code, code);
    assert.ok(error.message.startsWith("서버 설명"));
    assert.ok(error.message.includes(guidance));
  });
});

test("서버 detail이 이미 재시도를 안내하는 오류(COMMON-005·009)는 문구를 덧붙이지 않는다", () => {
  // given
  const cases = [
    [
      503,
      "COMMON-009",
      "일시적으로 서비스를 사용할 수 없습니다. 잠시 후 다시 시도하세요.",
    ],
    [
      409,
      "COMMON-005",
      "대상의 상태나 버전이 바뀌었습니다. 최신 정보를 확인한 뒤 다시 시도하세요.",
    ],
  ] as const;

  // when
  const messages = cases.map(
    ([status, code, detail]) =>
      toApiError(new Response(null, { status }), { code, detail }).message,
  );

  // then
  assert.deepEqual(
    messages,
    cases.map(([, , detail]) => detail),
  );
});

test("404는 서버 설명을 그대로 두고 일괄 문구로 바꾸지 않는다", () => {
  // given
  const body = {
    code: "COMMON-004",
    detail: "요청한 대상을 찾을 수 없습니다.",
  };

  // when
  const error = toApiError(new Response(null, { status: 404 }), body);

  // then
  assert.equal(error.message, "요청한 대상을 찾을 수 없습니다.");
  assert.equal(isNotFound(error), true);
});
