import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanup, render, screen } from "@testing-library/react";
import { BrandLogo } from "./BrandLogo";

test("로고는 접근 가능한 이름 하나와 기업용 꼬리표를 가진다", (t) => {
  t.after(cleanup);
  // given

  // when
  render(<BrandLogo />);

  // then
  const logo = screen.getByRole("img", { name: "1ST WON 기업용" });
  assert.match(logo.textContent ?? "", /기업용/);
  assert.equal(screen.getAllByRole("img").length, 1);
});
