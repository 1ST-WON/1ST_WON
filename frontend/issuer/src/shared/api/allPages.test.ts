import assert from "node:assert/strict";
import { test } from "node:test";
import { allPages } from "./allPages";

test("21건 이상이면 totalCount를 따라 마지막 페이지의 사업까지 모은다", async () => {
  // given
  const source = Array.from({ length: 21 }, (_, index) => `project-${index}`);
  const pageSize = 20;

  // when
  const result = await allPages(async (page) => ({
    items: source.slice(page * pageSize, (page + 1) * pageSize),
    totalCount: source.length,
    size: pageSize,
  }));

  // then
  assert.equal(result.items.at(-1), "project-20");
  assert.equal(result.totalCount, 21);
});
