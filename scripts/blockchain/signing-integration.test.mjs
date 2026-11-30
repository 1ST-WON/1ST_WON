import test from "node:test";
import assert from "node:assert/strict";

import { Wallet, Transaction } from "ethers";

import { sign } from "./operator.mjs";

import { prepareDeploymentTransaction } from "./sepolia-deploy.mjs";

const owner = Wallet.createRandom();

function mockProvider() {
  return {
    getNetwork: async () => ({
      chainId: 11155111n,
    }),

    getTransactionCount: async () => 3,

    getFeeData: async () => ({
      maxFeePerGas: 2000000000n,
      maxPriorityFeePerGas: 1000000000n,
    }),

    estimateGas: async () => 5000000n,
  };
}

test("signs an unsigned TREX deployment transaction", async () => {
  // given
  const unsigned = await prepareDeploymentTransaction(
    mockProvider(),
    owner.address,
    "Token",
    [],
  );

  // when
  const raw = await sign(owner, unsigned, {
    deploy: true,
    role: "owner",
    owner: owner.address,
  });

  const signed = Transaction.from(raw);

  // then
  assert.equal(signed.from, owner.address);
  assert.equal(signed.chainId, 11155111n);
  assert.equal(signed.to, null);
  assert.equal(signed.data, unsigned.data);
  assert.equal(signed.nonce, unsigned.nonce);
  assert.ok(signed.signature);
});

test("rejects deployment without explicit deployment mode", async () => {
  // given
  const unsigned = await prepareDeploymentTransaction(
    mockProvider(),
    owner.address,
    "Token",
    [],
  );

  // when
  // then
  await assert.rejects(
    sign(owner, unsigned, {
      role: "owner",
      owner: owner.address,
    }),
  );
});
