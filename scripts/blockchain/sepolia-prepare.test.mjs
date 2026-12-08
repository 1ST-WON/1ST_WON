import assert from "node:assert/strict";
import {
  mkdtempDisposable,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Interface, Transaction, ZeroAddress } from "ethers";
import { runPrepare } from "./sepolia-prepare.mjs";
import {
  loadBusinessDeploymentArtifact,
  loadTREXArtifact,
} from "./trex-artifacts.mjs";

const OWNER = "0x0000000000000000000000000000000000000001";
const OPERATOR = "0x0000000000000000000000000000000000000002";
const FACTORY = "0x0000000000000000000000000000000000000003";
const TOKEN = "0x0000000000000000000000000000000000000004";
const AUTHORITY = "0x0000000000000000000000000000000000000005";
const ID_FACTORY = "0x0000000000000000000000000000000000000006";
const CLAIM_ISSUER = "0x0000000000000000000000000000000000000007";
const CANDIDATE = "0x0000000000000000000000000000000000000008";
const TX_HASH = "0x" + "a".repeat(64);
const BLOCK_HASH = "0x" + "b".repeat(64);
const RPC_KEY = "synthetic-rpc-key-must-not-appear";
const RPC_URL = `https://rpc.example.invalid/${RPC_KEY}`;
const COMMON = {
  chainId: "11155111",
  ownerAddress: OWNER,
  operatorAddress: OPERATOR,
};
const SUITE = {
  ...COMMON,
  factoryAddress: FACTORY,
  claimIssuerAddress: CLAIM_ISSUER,
  salt: " WattON ",
  name: "WattON",
  symbol: "WATT",
};
const BUSINESS = {
  ...COMMON,
  factoryAddress: FACTORY,
  tokenAddress: TOKEN,
  salt: SUITE.salt,
  contractName: "InitialIssuance",
};
const AGENT = {
  ...BUSINESS,
  contractAddress: CANDIDATE,
  deploymentTxHash: TX_HASH,
};
const DEPLOY = {
  ...COMMON,
  contractName: "TREXFactory",
  implementationAuthorityAddress: AUTHORITY,
  idFactoryAddress: ID_FACTORY,
};
const INITIALIZE = {
  ...COMMON,
  contractName: "IdFactory",
  contractAddress: ID_FACTORY,
  functionName: "addTokenFactory",
  args: [FACTORY],
};
const OUTPUT_FIELDS = [
  "chainId",
  "type",
  "nonce",
  "to",
  "data",
  "value",
  "gasLimit",
  "maxFeePerGas",
  "maxPriorityFeePerGas",
];
const officialInterfaces = new Map();

function iface(name) {
  if (!officialInterfaces.has(name)) {
    officialInterfaces.set(name, new Interface(loadTREXArtifact(name).abi));
  }
  return officialInterfaces.get(name);
}

function providerFixture(t, options = {}) {
  const targets = {
    [FACTORY]: "TREXFactory",
    [AUTHORITY]: "TREXImplementationAuthority",
    [ID_FACTORY]: "IdFactory",
    [CLAIM_ISSUER]: "ClaimIssuer",
    [TOKEN]: "Token",
  };
  const createSigner = t.mock.fn();
  const send = t.mock.fn();
  let currentRound = -1;
  const getTransactionCount = t.mock.fn(async (sender, tag) => {
    assert.equal(sender, OWNER);
    if (tag === "pending") currentRound += 1;
    if (options.nonceError) throw new Error(`private exception for ${RPC_URL}`);
    return options.nonces?.[currentRound]?.[tag] ?? 7;
  });
  const deployment = {
    hash: TX_HASH,
    blockHash: BLOCK_HASH,
    from: OWNER,
    to: null,
  };
  const provider = {
    getNetwork: async () => {
      if (options.networkError)
        throw new Error(`private exception for ${RPC_URL}`);
      return { chainId: options.chainId ?? 11155111n };
    },
    getCode: async () => "0x6000",
    call: async ({ to, data }) => {
      const contract =
        to === CANDIDATE
          ? new Interface(loadBusinessDeploymentArtifact("InitialIssuance").abi)
          : iface(targets[to]);
      const { name } = contract.parseTransaction({ data });
      const values = {
        [FACTORY]: {
          owner: options.factoryOwner ?? OWNER,
          getToken: options.suite ? ZeroAddress : TOKEN,
          getImplementationAuthority: AUTHORITY,
          getIdFactory: ID_FACTORY,
        },
        [AUTHORITY]: { getCurrentVersion: [4, 1, 3], getTREXFactory: FACTORY },
        [ID_FACTORY]: { owner: OWNER, isTokenFactory: !options.initialize },
        [CLAIM_ISSUER]: { keyHasPurpose: true },
        [TOKEN]: { owner: OWNER, isAgent: options.already ?? false },
        [CANDIDATE]: { token: TOKEN, operator: OPERATOR },
      };
      assert.ok(Object.hasOwn(values[to], name));
      return contract.encodeFunctionResult(name, [values[to][name]]);
    },
    getTransactionReceipt: async () => ({
      ...deployment,
      contractAddress: CANDIDATE,
      blockNumber: 9,
      status: 1,
    }),
    getBlock: async (tag) =>
      tag === "finalized" ? { number: 10 } : { number: 9, hash: BLOCK_HASH },
    getTransaction: async () => {
      const artifact = loadBusinessDeploymentArtifact("InitialIssuance");
      const args = new Interface(artifact.abi).encodeDeploy([TOKEN, OPERATOR]);
      return { ...deployment, data: artifact.bytecode + args.slice(2) };
    },
    getFeeData: async () => ({ maxFeePerGas: 20n, maxPriorityFeePerGas: 1n }),
    estimateGas: t.mock.fn(async () => 100000n),
    getTransactionCount,
    destroy: t.mock.fn(),
    getSigner: createSigner,
    signTransaction: createSigner,
    broadcastTransaction: send,
    sendTransaction: send,
    send,
  };
  t.after(() => {
    assert.equal(createSigner.mock.callCount(), 0);
    assert.equal(send.mock.callCount(), 0);
  });
  return provider;
}

async function fixture(t, command, input, options = {}) {
  const directory = await mkdtempDisposable(join(tmpdir(), "won-ct-prepare-"));
  t.after(() => directory.remove());
  const inputPath = join(directory.path, "public.json");
  const outputPath = join(directory.path, "unsigned.json");
  await writeFile(
    inputPath,
    typeof input === "string" ? input : JSON.stringify(input),
  );
  const provider = providerFixture(t, options);
  const createProvider = t.mock.fn(() => provider);
  const stdout = [];
  const stderr = [];
  const args = [command, "--input", inputPath, "--output", outputPath];
  const run = (argv = args, env = { BLOCKCHAIN_RPC_URL: RPC_URL }) =>
    runPrepare(argv, {
      env,
      createProvider,
      stdout: (line) => stdout.push(line),
      stderr: (line) => stderr.push(line),
    });
  return {
    args,
    outputPath,
    run,
    stdout,
    stderr,
    provider,
    createProvider,
    files: () => readdir(directory.path),
  };
}

for (const [command, input, options, target, abiName, method] of [
  ["deploy", DEPLOY, {}, null],
  [
    "initialize",
    INITIALIZE,
    { initialize: true },
    ID_FACTORY,
    "IdFactory",
    "addTokenFactory",
  ],
  ["suite", SUITE, { suite: true }, FACTORY, "TREXFactory", "deployTREXSuite"],
  ["business", BUSINESS, {}, null],
  ["agent", AGENT, {}, TOKEN, "Token", "addAgent"],
]) {
  test(`runs ${command} and writes a ct:sign compatible transaction`, async (t) => {
    const cli = await fixture(t, command, input, options);

    assert.equal(await cli.run(), 0);
    assert.equal(cli.createProvider.mock.callCount(), 1);
    assert.deepEqual(cli.stderr, []);
    const output = JSON.parse(await readFile(cli.outputPath, "utf8"));
    assert.deepEqual(Object.keys(output).sort(), [...OUTPUT_FIELDS].sort());
    assert.equal(output.to, target);
    assert.equal(output.chainId, "11155111");
    assert.equal(output.type, 2);
    assert.equal(output.nonce, 7);
    assert.equal(Transaction.from(output).isSigned(), false);
    if (method) {
      const parsed = iface(abiName).parseTransaction(output);
      assert.equal(parsed.name, method);
      if (command === "suite") {
        assert.equal(parsed.args[0], SUITE.salt);
        assert.equal(parsed.args[1].owner, OWNER);
      }
      if (command === "agent") assert.equal(parsed.args[0], CANDIDATE);
      if (command === "initialize") assert.equal(parsed.args[0], FACTORY);
    } else {
      const artifact =
        command === "deploy"
          ? loadTREXArtifact("TREXFactory")
          : loadBusinessDeploymentArtifact("InitialIssuance");
      const args =
        command === "deploy" ? [AUTHORITY, ID_FACTORY] : [TOKEN, OPERATOR];
      assert.equal(
        output.data,
        artifact.bytecode +
          new Interface(artifact.abi).encodeDeploy(args).slice(2),
      );
    }
    assert.equal(cli.provider.getTransactionCount.mock.callCount(), 6);
    assert.deepEqual((await cli.files()).sort(), [
      "public.json",
      "unsigned.json",
    ]);
  });
}

for (const [label, command, input, message] of [
  ["unknown command", "publish", DEPLOY, /Usage/],
  ["syntax error", "deploy", "{", /valid JSON/],
  [
    "missing field",
    "deploy",
    { ...DEPLOY, ownerAddress: undefined },
    /missing or unsupported/,
  ],
  [
    "excess field",
    "deploy",
    { ...DEPLOY, rpcUrl: RPC_URL },
    /missing or unsupported/,
  ],
  [
    "unsupported artifact",
    "deploy",
    { ...DEPLOY, contractName: "TradingControls" },
    /Unsupported official/,
  ],
  [
    "unsupported business contract",
    "business",
    { ...BUSINESS, contractName: "TradingControls" },
    /Unsupported business/,
  ],
  ["wrong Chain ID", "deploy", { ...DEPLOY, chainId: "1" }, /chainId/],
  [
    "wrong Owner address",
    "deploy",
    { ...DEPLOY, ownerAddress: RPC_KEY },
    /invalid public address/,
  ],
  [
    "same role",
    "deploy",
    { ...DEPLOY, operatorAddress: OWNER },
    /must be distinct/,
  ],
  [
    "duplicate escaped key",
    "deploy",
    String.raw`{"chainId":"11155111","chain\u0049d":"11155111"}`,
    /duplicate key/,
  ],
  [
    "nested duplicate",
    "initialize",
    '{"args":[{"version":1,"version":2}]}',
    /duplicate key/,
  ],
  [
    "malformed initialization args",
    "initialize",
    { ...INITIALIZE, args: [] },
    /invalid arguments/,
  ],
]) {
  test(`rejects ${label} before creating a provider`, async (t) => {
    const cli = await fixture(t, command, input);
    assert.equal(await cli.run(), 1);
    assert.equal(cli.createProvider.mock.callCount(), 0);
    assert.match(cli.stderr[0], message);
    assert.ok(!cli.stderr.join("").includes(RPC_KEY));
    assert.deepEqual(await cli.files(), ["public.json"]);
  });
}

test("rejects unknown, repeated and extra CLI arguments before provider creation", async (t) => {
  const cli = await fixture(t, "deploy", DEPLOY);
  for (const extra of [
    ["--force"],
    ["--input", "second.json"],
    ["suite"],
    ["--"],
  ]) {
    assert.equal(await cli.run([...cli.args, ...extra]), 1);
  }
  assert.equal(cli.createProvider.mock.callCount(), 0);
  assert.deepEqual(await cli.files(), ["public.json"]);
});

test("requires a shell HTTPS RPC URL and blocks diagnostic settings before provider creation", async (t) => {
  const cli = await fixture(t, "deploy", DEPLOY);
  for (const env of [
    {},
    { BLOCKCHAIN_RPC_URL: "http://rpc.example.invalid" },
    ...["NODE_DEBUG", "NODE_DEBUG_NATIVE", "NODE_OPTIONS"].map((name) => ({
      BLOCKCHAIN_RPC_URL: RPC_URL,
      [name]: "*",
    })),
  ]) {
    assert.equal(await cli.run(cli.args, env), 1);
  }
  assert.equal(cli.createProvider.mock.callCount(), 0);
  assert.ok(!cli.stderr.join("").includes(RPC_KEY));
});

for (const [label, command, input, options, message] of [
  ["wrong RPC network", "deploy", DEPLOY, { chainId: 1n }, /Sepolia/],
  [
    "helper validation failure",
    "suite",
    SUITE,
    { suite: true, factoryOwner: OPERATOR },
    /Factory Owner mismatch/,
  ],
  [
    "provider exception",
    "deploy",
    DEPLOY,
    { networkError: true },
    /^Could not prepare the unsigned transaction\.$/,
  ],
  [
    "nonce lookup error",
    "deploy",
    DEPLOY,
    { nonceError: true },
    /Could not verify the Owner nonce/,
  ],
  [
    "pending nonce mismatch",
    "deploy",
    DEPLOY,
    { nonces: [{ pending: 8 }] },
    /unconfirmed transaction/,
  ],
  [
    "finalized nonce mismatch",
    "deploy",
    DEPLOY,
    { nonces: [{ finalized: 6 }] },
    /unconfirmed transaction/,
  ],
  [
    "nonce changes before publication",
    "deploy",
    DEPLOY,
    {
      nonces: [{}, { pending: 8, latest: 8, finalized: 8 }],
    },
    /nonce changed/,
  ],
]) {
  test(`handles ${label} without partial files or private diagnostics`, async (t) => {
    const cli = await fixture(t, command, input, options);
    assert.equal(await cli.run(), 1);
    assert.match(cli.stderr[0], message);
    assert.ok(!cli.stderr.join("").includes(RPC_KEY));
    assert.ok(!cli.stderr.join("").includes("private exception"));
    assert.deepEqual(await cli.files(), ["public.json"]);
  });
}

test("an existing output survives a complete preparation attempt", async (t) => {
  const cli = await fixture(t, "deploy", DEPLOY);
  await writeFile(cli.outputPath, "keep this");
  assert.equal(await cli.run(), 1);
  assert.match(cli.stderr[0], /already exists/);
  assert.equal(await readFile(cli.outputPath, "utf8"), "keep this");
  assert.deepEqual((await cli.files()).sort(), [
    "public.json",
    "unsigned.json",
  ]);
});

test("two concurrent attempts publish one complete file and clean up both temporary files", async (t) => {
  const cli = await fixture(t, "deploy", DEPLOY);
  assert.deepEqual((await Promise.all([cli.run(), cli.run()])).sort(), [0, 1]);
  assert.match(cli.stderr[0], /already exists/);
  assert.equal(JSON.parse(await readFile(cli.outputPath, "utf8")).nonce, 7);
  assert.deepEqual((await cli.files()).sort(), [
    "public.json",
    "unsigned.json",
  ]);
});

test("cleans temporary files when publication fails", async (t) => {
  const cli = await fixture(t, "deploy", DEPLOY);
  await mkdir(cli.outputPath);
  assert.equal(await cli.run(), 1);
  assert.deepEqual((await cli.files()).sort(), [
    "public.json",
    "unsigned.json",
  ]);
  assert.deepEqual(await readdir(cli.outputPath), []);
});

test("already configured succeeds without nonce checks, gas estimation or output", async (t) => {
  const cli = await fixture(t, "agent", AGENT, {
    already: true,
    nonceError: true,
  });
  assert.equal(await cli.run(), 0);
  assert.deepEqual(cli.stdout, ["already-configured"]);
  assert.equal(cli.provider.getTransactionCount.mock.callCount(), 0);
  assert.equal(cli.provider.estimateGas.mock.callCount(), 0);
  assert.deepEqual(await cli.files(), ["public.json"]);
});
