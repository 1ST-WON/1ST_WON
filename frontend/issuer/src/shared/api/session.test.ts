import assert from "node:assert/strict";
import { test } from "node:test";
import { installMemorySessionStorage } from "@/shared/test/memorySessionStorage";
import { clearIssuerSession, queryClient } from "./session";

test("세션을 정리하면 업무 쿼리 캐시와 메뉴·사업별 첨부 기록만 지운다", (t) => {
  // given
  const store = installMemorySessionStorage(t, [
    ["issuer.menu", "open"],
    ["issuer.docs.project-a", "[]"],
    ["unrelated", "keep"],
  ]);
  queryClient.setQueryData(["companies"], { items: ["A"] });
  queryClient.setQueryData(["projects", "A", 20], { items: [] });

  // when
  clearIssuerSession();

  // then
  assert.equal(queryClient.getQueryCache().getAll().length, 0);
  assert.deepEqual([...store.keys()], ["unrelated"]);
});
