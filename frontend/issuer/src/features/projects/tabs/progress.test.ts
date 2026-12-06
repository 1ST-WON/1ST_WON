import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test } from "node:test";
import { progressDone } from "./Overview";

test("발행 신청은 신청 ID로, 계약은 ACCEPTED로 각각 완료되고 공모는 PAYMENT_CONFIRMED도 완료로 본다", () => {
  // given
  const applied = {
    status: "APPROVED" as const,
    offeringId: null,
    issuanceApplicationId: "application-1",
  };
  const offered = { ...applied, offeringId: "offering-1" };

  // when
  const beforeContract = progressDone({
    project: applied,
    contractStatus: "PROPOSED",
    offeringStatus: undefined,
    fundingStatus: undefined,
  });
  const contracted = progressDone({
    project: applied,
    contractStatus: "ACCEPTED",
    offeringStatus: undefined,
    fundingStatus: undefined,
  });
  const paymentConfirmed = progressDone({
    project: offered,
    contractStatus: undefined,
    offeringStatus: "PAYMENT_CONFIRMED",
    fundingStatus: "PENDING",
  });

  // then
  assert.deepEqual(beforeContract, [true, true, true, false, false, false]);
  assert.deepEqual(contracted, [true, true, true, true, false, false]);
  assert.deepEqual(paymentConfirmed, [true, true, true, true, true, false]);
});
