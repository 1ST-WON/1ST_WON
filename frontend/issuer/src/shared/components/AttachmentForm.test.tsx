import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { ApiError } from "@/shared/api/errors";
import { MAX_ATTACHMENT_BYTES } from "@/shared/lib/attachment";
import { AttachmentForm } from "./AttachmentForm";

const TYPES = { BUSINESS_REGISTRATION: "사업자등록증", OTHER: "기타" };

type Call = { file: File; documentType: string };

function setup(state: { isPending?: boolean; error?: unknown } = {}) {
  const calls: Call[] = [];
  let finish: () => void = () => undefined;
  render(
    <AttachmentForm
      types={TYPES}
      defaultType="BUSINESS_REGISTRATION"
      upload={{
        isPending: state.isPending ?? false,
        error: state.error ?? null,
        mutate: (input, options) => {
          calls.push(input);
          finish = options.onSuccess;
        },
      }}
    />,
  );
  return { calls, finish: () => finish() };
}

const pdf = (size = 8, name = "a.pdf") =>
  new File([new Uint8Array(size)], name, { type: "application/pdf" });

function choose(file: File) {
  fireEvent.change(screen.getByLabelText("첨부 파일"), {
    target: { files: [file] },
  });
}

const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "첨부하기" }));

test("파일 없이 첨부하면 선택하라고 안내하고 올리지 않는다", (t) => {
  t.after(cleanup);
  // given
  const { calls } = setup();

  // when
  submit();

  // then
  assert.equal(
    screen.getByRole("alert").textContent,
    "첨부할 파일을 선택해 주세요.",
  );
  assert.equal(calls.length, 0);
});

test("형식이 아니거나 크기가 0·10MB 초과면 올리기 전에 한 문장으로 막는다", (t) => {
  t.after(cleanup);
  // given
  const { calls } = setup();
  const bad = [
    new File(["x"], "a.txt", { type: "text/plain" }),
    pdf(0),
    pdf(MAX_ATTACHMENT_BYTES + 1),
  ];

  // when
  const messages = bad.map((file) => {
    choose(file);
    submit();
    return screen.getByRole("alert").textContent;
  });

  // then
  assert.deepEqual(
    messages,
    Array(3).fill("PDF·JPG·PNG 파일만, 10MB까지 올릴 수 있어요."),
  );
  assert.equal(calls.length, 0);
});

test("정확히 10MB인 파일은 통과하고, 고른 파일 이름·크기를 보여 주며 지울 수 있다", (t) => {
  t.after(cleanup);
  // given
  const { calls } = setup();

  // when
  choose(pdf(MAX_ATTACHMENT_BYTES, "big.pdf"));
  const shown = screen.getByText(/big\.pdf · 10\.0MB/);
  submit();

  // then
  assert.ok(shown);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].documentType, "BUSINESS_REGISTRATION");
  fireEvent.click(screen.getByRole("button", { name: "선택한 파일 지우기" }));
  assert.equal(screen.queryByText(/big\.pdf/), null);
});

test("끌어다 놓은 파일을 고르고 올리기에 성공하면 선택을 비운다", (t) => {
  t.after(cleanup);
  // given
  const { calls, finish } = setup();
  const zone = screen.getByText("파일 선택 또는 끌어다 놓기").parentElement!;

  // when
  fireEvent.drop(zone, { dataTransfer: { files: [pdf(8, "drop.pdf")] } });
  submit();
  act(() => finish());

  // then
  assert.equal(calls[0].file.name, "drop.pdf");
  assert.equal(screen.queryByText(/drop\.pdf/), null);
});

test("올리는 중에는 버튼이 막히고 문구가 바뀌어 중복으로 올라가지 않는다", (t) => {
  t.after(cleanup);
  // given
  const { calls } = setup({ isPending: true });
  choose(pdf());
  const button = screen.getByRole("button", { name: "올리는 중…" });

  // when
  fireEvent.click(button);

  // then
  assert.equal((button as HTMLButtonElement).disabled, true);
  assert.equal(calls.length, 0);
});

test("실패는 원인별 한 문장으로만 보여 준다(저장소·형식)", (t) => {
  t.after(cleanup);
  // given
  const storage = new ApiError(
    503,
    "COMMON-009",
    "일시적인 오류가 발생했습니다. 잠시 후 다시 시도하세요.",
  );
  const format = new ApiError(400, "COMMON-001", "입력값을 확인하세요.");

  // when
  setup({ error: storage });
  const storageText = screen.getByRole("alert").textContent;
  cleanup();
  setup({ error: format });
  const formatText = screen.getByRole("alert").textContent;

  // then
  assert.equal(
    storageText,
    "파일을 저장하지 못했어요. 잠시 후 다시 첨부해 주세요.",
  );
  assert.equal(formatText, "PDF·JPG·PNG 파일만, 10MB까지 올릴 수 있어요.");
});

test("선택 영역 어디를 눌러도 파일 창이 열리고, 새 파일을 고르면 이전 실패 문구가 지워진다", (t) => {
  t.after(cleanup);
  // given
  let reset = 0;
  const input = () => screen.getByLabelText("첨부 파일") as HTMLInputElement;
  render(
    <AttachmentForm
      types={TYPES}
      defaultType="BUSINESS_REGISTRATION"
      upload={{
        isPending: false,
        error: new ApiError(503, "COMMON-009", "서버 문구"),
        reset: () => reset++,
        mutate: () => undefined,
      }}
    />,
  );
  let opened = 0;
  input().click = () => {
    opened++;
  };

  // when
  fireEvent.click(
    screen.getByText("파일 선택 또는 끌어다 놓기").parentElement!,
  );
  choose(pdf());

  // then
  assert.equal(opened, 1);
  assert.equal(reset, 1);
});
