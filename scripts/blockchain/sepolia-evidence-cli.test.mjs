import assert from "node:assert/strict";
import {
  mkdir,
  mkdtempDisposable,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { getCreateAddress } from "ethers";
import { runEvidence } from "./sepolia-evidence-cli.mjs";
import { buildDeploymentRequest } from "./sepolia-deploy.mjs";

const RPC_KEY = "fixture-rpc-auth-key";
const RPC_URL = "https://rpc.example.invalid/" + RPC_KEY;
const OWNER = "0x0000000000000000000000000000000000000001";
const OPERATOR = "0x0000000000000000000000000000000000000002";
const TOKEN = getCreateAddress({ from: OWNER, nonce: 1 });
const TX_HASH = "0x" + "a".repeat(64);
const BLOCK_HASH = "0x" + "b".repeat(64);
const INPUT = {
  chainId: "11155111",
  operationId: "token-implementation",
  infrastructureId: "local",
  dependsOn: [],
  txHash: TX_HASH,
  request: {
    kind: "deploy",
    contractName: "Token",
    ownerAddress: OWNER,
    operatorAddress: OPERATOR,
  },
};

async function fixture(t) {
  const temporary = await mkdtempDisposable(join(tmpdir(), "won-evidence-"));
  t.after(() => temporary.remove());
  const path = (name) => join(temporary.path, name);
  const input = path("input.json");
  const journal = path("journal.json");
  const output = path("manifest.json");
  await writeFile(input, JSON.stringify(INPUT));
  const { data } = await buildDeploymentRequest("Token");
  const tx = {
    hash: TX_HASH,
    from: OWNER,
    to: null,
    blockNumber: 4,
    blockHash: BLOCK_HASH,
  };
  const sign = t.mock.fn();
  const send = t.mock.fn();
  const provider = {
    getNetwork: async () => ({ chainId: 11155111n }),
    getBlock: async () => ({ number: 4, hash: BLOCK_HASH }),
    getTransaction: async () => ({
      ...tx,
      data,
      chainId: 11155111n,
      value: 0n,
      nonce: 1,
    }),
    getTransactionReceipt: async () => ({
      ...tx,
      status: 1,
      contractAddress: TOKEN,
      index: 0,
    }),
    getCode: async () => "0x6000",
    getSigner: sign,
    signTransaction: sign,
    send,
    broadcastTransaction: send,
  };
  const createProvider = t.mock.fn(() => provider);
  const stdout = [];
  const stderr = [];
  const invoke = (argv, env = { BLOCKCHAIN_RPC_URL: RPC_URL }) =>
    runEvidence(argv, {
      env,
      createProvider,
      stdout: (line) => stdout.push(line),
      stderr: (line) => stderr.push(line),
    });
  t.after(() => {
    assert.equal(sign.mock.callCount(), 0);
    assert.equal(send.mock.callCount(), 0);
  });
  return {
    input,
    journal,
    output,
    createProvider,
    provider,
    stdout,
    stderr,
    invoke,
    collect: () => invoke(["collect", "--input", input, "--journal", journal]),
    files: () => readdir(temporary.path),
  };
}

test("collect is idempotent and status reads the journal without a provider", async (t) => {
  const cli = await fixture(t);
  assert.equal(await cli.collect(), 0);
  const contents = await readFile(cli.journal, "utf8");
  assert.equal(JSON.parse(contents).operations.length, 1);
  assert.equal(await cli.collect(), 0);
  assert.equal(await readFile(cli.journal, "utf8"), contents);
  assert.equal(cli.stdout.at(-1), "already-recorded");
  const count = cli.createProvider.mock.callCount();
  assert.equal(await cli.invoke(["status", "--journal", cli.journal], {}), 0);
  assert.equal(cli.createProvider.mock.callCount(), count);
  assert.equal(JSON.parse(cli.stdout.at(-1))[0].missing.length, 14);
  assert.deepEqual((await cli.files()).sort(), ["input.json", "journal.json"]);
});

test("locks a journal while collecting and leaves one complete record", async (t) => {
  const cli = await fixture(t);
  const { promise: entered, resolve: enter } = Promise.withResolvers();
  const { promise: proceed, resolve: release } = Promise.withResolvers();
  const getNetwork = cli.provider.getNetwork;
  cli.provider.getNetwork = async () => {
    enter();
    await proceed;
    return getNetwork();
  };
  const first = cli.collect();
  try {
    await Promise.race([
      entered,
      first.then(() => assert.fail("First operation never held the lock")),
    ]);
    assert.equal(await cli.collect(), 1);
    assert.match(cli.stderr.at(-1), /locked/);
  } finally {
    release();
  }
  assert.equal(await first, 0);
  assert.equal(
    JSON.parse(await readFile(cli.journal, "utf8")).operations.length,
    1,
  );
  assert.deepEqual((await cli.files()).sort(), ["input.json", "journal.json"]);
});

test("keeps journal and manifest bytes unchanged on conflicts and incomplete finalization", async (t) => {
  const cli = await fixture(t);
  assert.equal(await cli.collect(), 0);
  const journal = await readFile(cli.journal, "utf8");
  await writeFile(
    cli.input,
    JSON.stringify({ ...INPUT, txHash: "0x" + "c".repeat(64) }),
  );
  assert.equal(await cli.collect(), 1);
  assert.match(cli.stderr.at(-1), /Conflicting operation/);
  assert.equal(await readFile(cli.journal, "utf8"), journal);
  const manifest =
    '{"schemaVersion":1,"chainId":"11155111","infrastructures":{},"securities":{},"transactions":{},"verification":{}}\n';
  await writeFile(cli.output, manifest);
  await writeFile(
    cli.input,
    JSON.stringify({
      chainId: "11155111",
      infrastructureId: "local",
      securityKey: "watton",
      sourceCommit: "a".repeat(40),
    }),
  );
  assert.equal(
    await cli.invoke([
      "finalize",
      "--input",
      cli.input,
      "--journal",
      cli.journal,
      "--output",
      cli.output,
    ]),
    1,
  );
  assert.match(cli.stderr.at(-1), /Required finalized/);
  assert.equal(await readFile(cli.output, "utf8"), manifest);
  assert.deepEqual((await cli.files()).sort(), [
    "input.json",
    "journal.json",
    "manifest.json",
  ]);
});

test("filesystem publication failure removes its temporary file and releases the lock", async (t) => {
  const cli = await fixture(t);
  const getReceipt = cli.provider.getTransactionReceipt;
  cli.provider.getTransactionReceipt = async () => {
    await mkdir(cli.journal);
    return getReceipt();
  };
  assert.equal(await cli.collect(), 1);
  assert.match(cli.stderr.at(-1), /atomically save|already exists/);
  assert.deepEqual(await readdir(cli.journal), []);
  assert.deepEqual((await cli.files()).sort(), ["input.json", "journal.json"]);
});

test("rejects unsafe options, duplicate keys and diagnostics without creating a provider", async (t) => {
  const cli = await fixture(t);
  const args = ["collect", "--input", cli.input, "--journal", cli.journal];
  assert.equal(await cli.invoke([...args, "--force"]), 1);
  assert.equal(
    await cli.invoke(args, { BLOCKCHAIN_RPC_URL: RPC_URL, NODE_DEBUG: "*" }),
    1,
  );
  await writeFile(cli.input, '{"chainId":"11155111","chainId":"11155112"}');
  assert.equal(await cli.collect(), 1);
  assert.match(cli.stderr.at(-1), /duplicate key/);
  assert.equal(cli.createProvider.mock.callCount(), 0);
  assert.ok(!cli.stderr.join("").includes(RPC_KEY));
  assert.deepEqual(await cli.files(), ["input.json"]);
});

test("sanitizes provider failures and blocks publication without printing the RPC secret", async (t) => {
  const cli = await fixture(t);
  cli.provider.getTransaction = async () => {
    throw new Error("Provider exception: " + RPC_URL);
  };
  assert.equal(await cli.collect(), 1);
  assert.deepEqual(cli.stderr, [
    "Could not verify or save deployment evidence.",
  ]);
  assert.deepEqual(await cli.files(), ["input.json"]);
});
