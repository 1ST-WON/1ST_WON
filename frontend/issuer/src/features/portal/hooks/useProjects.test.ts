import assert from "node:assert/strict";
import { test } from "node:test";
import { groupProjects, type ProjectSummary } from "./useProjects";

const project = (
  projectId: string,
  securityId: string | null,
): ProjectSummary => ({
  projectId,
  name: projectId,
  status: "APPROVED",
  offeringId: securityId ? `offering-${projectId}` : null,
  securityId,
});

test("증권이 없으면 준비 중, 증권이 있으면 운영 중, 증권이 소멸했으면 종료이고 상태를 모르면 운영 중으로 둔다", () => {
  // given
  const lifecycle: Record<string, "ISSUED" | "EXTINGUISHED"> = {
    "sec-live": "ISSUED",
    "sec-done": "EXTINGUISHED",
  };

  // when
  const groups = groupProjects(
    [
      project("prep", null),
      project("live", "sec-live"),
      project("done", "sec-done"),
      project("unknown", "sec-unknown"),
    ],
    (securityId) => lifecycle[securityId],
  );

  // then
  assert.deepEqual(
    {
      prep: groups.prep.map((p) => p.projectId),
      live: groups.live.map((p) => p.projectId),
      done: groups.done.map((p) => p.projectId),
    },
    { prep: ["prep"], live: ["live", "unknown"], done: ["done"] },
  );
});
