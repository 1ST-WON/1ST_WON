import test from "node:test";
import assert from "node:assert/strict";

import { buildUnsignedTransaction } from "./sepolia-transaction.mjs";

const OWNER = "0x0000000000000000000000000000000000000001";
const FACTORY = "0x0000000000000000000000000000000000000002";

function mockProvider({
  chainId = 11155111n,
  maxFeePerGas = 2000000000n,
  maxPriorityFeePerGas = 1000000000n,
} = {}) {
  return {
    getNetwork: async () => ({ chainId }),

    getTransactionCount: async (address, blockTag) => {
      assert.equal(address, OWNER);
      assert.equal(blockTag, "pending");

      return 3;
    },

    getFeeData: async () => ({
      maxFeePerGas,
      maxPriorityFeePerGas,
    }),

    estimateGas: async (transaction) => {
      assert.equal(transaction.from, OWNER);

      return 100000n;
    },
  };
}

test("builds an unsigned Sepolia deployment transaction", async () => {
  const transaction = await buildUnsignedTransaction(mockProvider(), OWNER, {
    to: null,
    data: "0x60006000f3",
  });

  assert.equal(transaction.chainId, "11155111");
  assert.equal(transaction.type, 2);
  assert.equal(transaction.to, null);
  assert.equal(transaction.data, "0x60006000f3");
  assert.equal(transaction.nonce, 3);
  assert.equal(transaction.gasLimit, "100000");
  assert.equal(transaction.maxFeePerGas, "2000000000");
  assert.equal(transaction.maxPriorityFeePerGas, "1000000000");
  assert.equal(transaction.value, "0");

  assert.equal(Object.hasOwn(transaction, "from"), false);
  assert.equal(Object.hasOwn(transaction, "signature"), false);
});

test("builds an unsigned Sepolia function call", async () => {
  const transaction = await buildUnsignedTransaction(mockProvider(), OWNER, {
    to: FACTORY,
    data: "0x12345678",
  });

  assert.equal(transaction.to, FACTORY);
  assert.equal(transaction.data, "0x12345678");
});

test("rejects a non-Sepolia network", async () => {
  await assert.rejects(
    buildUnsignedTransaction(mockProvider({ chainId: 31337n }), OWNER, {
      to: null,
      data: "0x60006000f3",
    }),
    /Sepolia/i,
  );
});

test("rejects invalid deployment bytecode", async () => {
  await assert.rejects(
    buildUnsignedTransaction(mockProvider(), OWNER, {
      to: null,
      data: "0x123",
    }),
    /data/i,
  );
});

test("rejects an invalid recipient address", async () => {
  await assert.rejects(
    buildUnsignedTransaction(mockProvider(), OWNER, {
      to: "invalid-address",
      data: "0x12345678",
    }),
    /address/i,
  );
});

test("rejects missing gas fee data", async () => {
  await assert.rejects(
    buildUnsignedTransaction(mockProvider({ maxFeePerGas: null }), OWNER, {
      to: null,
      data: "0x60006000f3",
    }),
    /fee/i,
  );
});

test("rejects priority fee greater than max fee", async () => {
  await assert.rejects(
    buildUnsignedTransaction(
      mockProvider({
        maxFeePerGas: 1000000000n,
        maxPriorityFeePerGas: 2000000000n,
      }),
      OWNER,
      {
        to: null,
        data: "0x60006000f3",
      },
    ),
    /fee/i,
  );
});
