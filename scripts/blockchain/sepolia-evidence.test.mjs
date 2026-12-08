import assert from "node:assert/strict";
import { mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  AbiCoder,
  getAddress,
  getCreateAddress,
  Interface,
  keccak256,
  ZeroAddress,
} from "ethers";
import { runEvidence } from "./sepolia-evidence-cli.mjs";
import {
  buildBusinessDeploymentRequest,
  buildDeploymentRequest,
  buildInitializationRequest,
  buildSuiteDeploymentRequest,
  buildTokenAgentRequest,
} from "./sepolia-deploy.mjs";
import {
  buildBrokerRegistrationRequest,
  collectEvidence,
  emptyJournal,
  finalizeManifest,
  journalStatus,
  runtimeCodeHash,
} from "./sepolia-evidence.mjs";
import {
  loadBusinessDeploymentArtifact,
  loadTREXArtifact,
} from "./trex-artifacts.mjs";

const address = (n) => getAddress("0x" + n.toString(16).padStart(40, "0"));
const hash = (n) => "0x" + n.toString(16).padStart(64, "0");
const OWNER = address(1);
const creationAddress = (nonce) => getCreateAddress({ from: OWNER, nonce });
const OPERATOR = address(2);
const COMMON = { ownerAddress: OWNER, operatorAddress: OPERATOR };
const CHAIN = { chainId: "11155111", infrastructureId: "local" };
const SOURCE_COMMIT = "a".repeat(40);
const OFFICIAL = [
  "Token",
  "ClaimTopicsRegistry",
  "IdentityRegistry",
  "IdentityRegistryStorage",
  "TrustedIssuersRegistry",
  "ModularCompliance",
  "TREXImplementationAuthority",
  "Identity",
  "ImplementationAuthority",
  "IdFactory",
  "TREXFactory",
  "ClaimIssuer",
];
const IMPLEMENTATIONS = [
  "tokenImplementation",
  "ctrImplementation",
  "irImplementation",
  "irsImplementation",
  "tirImplementation",
  "mcImplementation",
];
const WORK = ["InitialIssuance", "TradeSettlement", "FinalRedemption"];
const VERSION = { major: 4, minor: 1, patch: 3 };
const abis = new Map();
function abi(name) {
  if (!abis.has(name)) {
    const artifact = WORK.includes(name)
      ? loadBusinessDeploymentArtifact(name)
      : loadTREXArtifact(name);
    abis.set(name, new Interface(artifact.abi));
  }
  return abis.get(name);
}

async function fixture(t, count = 1) {
  const plan = [];
  const transactions = new Map();
  const receipts = new Map();
  const chainState = new Map();
  const logs = [];
  const invalidCodes = new Set();
  const settings = { chainId: 11155111n, finalized: 200, wrongBlock: -1 };
  const sign = t.mock.fn();
  const send = t.mock.fn();
  const setState = (target, name, values) =>
    chainState.set(target, { name, values });
  const event = (name, type, emitter, args) => ({
    ...abi(name).encodeEventLog(type, args),
    address: emitter,
    removed: false,
  });

  function record(
    operationId,
    request,
    dependsOn,
    expected,
    { contractAddress = null, securityKey, events = [] } = {},
  ) {
    const n = plan.length + 1;
    const txHash = hash(n);
    const blockHash = hash(n + 1000);
    const entry = {
      ...CHAIN,
      operationId,
      txHash,
      dependsOn,
      request: { ...COMMON, ...request },
      ...(securityKey ? { securityKey } : {}),
    };
    const common = {
      hash: txHash,
      from: OWNER,
      to: expected.to,
      blockNumber: n,
      blockHash,
    };
    transactions.set(txHash, {
      ...common,
      data: expected.data,
      value: 0n,
      chainId: 11155111n,
      nonce: n - 1,
    });
    receipts.set(txHash, {
      ...common,
      status: 1,
      index: 0,
      contractAddress,
      logs: events.map((value, index) => ({ ...value, blockNumber: n, index })),
    });
    for (const log of receipts.get(txHash).logs) logs.push(log);
    plan.push(entry);
    return entry;
  }

  const deployed = Object.fromEntries(
    OFFICIAL.map((name, index) => [
      name,
      creationAddress(index < 7 ? index : index + 1),
    ]),
  );
  const implementationArgs = Object.fromEntries(
    IMPLEMENTATIONS.map((field, index) => [field, deployed[OFFICIAL[index]]]),
  );
  const {
    TREXFactory: factory,
    TREXImplementationAuthority: authority,
    IdFactory: idFactory,
    ClaimIssuer: claimIssuer,
  } = deployed;
  async function deploy(name, fields = {}, args = [], dependencies = []) {
    record(
      name,
      { kind: "deploy", contractName: name, ...fields },
      dependencies,
      await buildDeploymentRequest(name, args),
      { contractAddress: deployed[name] },
    );
  }
  function initialize(contractName, functionName, args, dependsOn) {
    const contractAddress = deployed[contractName];
    record(
      functionName,
      { kind: "initialize", contractName, functionName, contractAddress, args },
      dependsOn,
      buildInitializationRequest(
        contractName,
        contractAddress,
        functionName,
        args,
      ),
    );
  }
  for (const name of OFFICIAL.slice(0, 6)) await deploy(name);
  await deploy("TREXImplementationAuthority", {}, [
    true,
    ZeroAddress,
    ZeroAddress,
  ]);
  initialize(
    "TREXImplementationAuthority",
    "addAndUseTREXVersion",
    [VERSION, implementationArgs],
    [...OFFICIAL.slice(0, 6), "TREXImplementationAuthority"],
  );
  await deploy("Identity", {}, [OWNER, true]);
  await deploy(
    "ImplementationAuthority",
    { implementationAddress: deployed.Identity },
    [deployed.Identity],
    ["Identity"],
  );
  await deploy(
    "IdFactory",
    { implementationAuthorityAddress: deployed.ImplementationAuthority },
    [deployed.ImplementationAuthority],
    ["ImplementationAuthority"],
  );
  await deploy(
    "TREXFactory",
    { implementationAuthorityAddress: authority, idFactoryAddress: idFactory },
    [authority, idFactory],
    ["IdFactory", "addAndUseTREXVersion"],
  );
  await deploy("ClaimIssuer", {}, [OWNER]);
  initialize(
    "TREXImplementationAuthority",
    "setTREXFactory",
    [factory],
    ["TREXImplementationAuthority", "TREXFactory"],
  );
  initialize(
    "IdFactory",
    "addTokenFactory",
    [factory],
    ["IdFactory", "TREXFactory"],
  );

  const tokens = new Map();
  const identities = new Map();
  setState(factory, "TREXFactory", {
    owner: OWNER,
    getToken: ([salt]) => tokens.get(salt),
    getIdFactory: idFactory,
    getImplementationAuthority: authority,
  });
  setState(idFactory, "IdFactory", {
    owner: OWNER,
    isTokenFactory: true,
    getIdentity: ([token]) => identities.get(token),
  });
  setState(authority, "TREXImplementationAuthority", {
    owner: OWNER,
    isReferenceContract: true,
    getCurrentVersion: VERSION,
    getContracts: implementationArgs,
    getTREXFactory: factory,
  });
  setState(deployed.ImplementationAuthority, "ImplementationAuthority", {
    owner: OWNER,
    getImplementation: deployed.Identity,
  });
  setState(claimIssuer, "ClaimIssuer", {
    keyHasPurpose: ([key, purpose]) =>
      key ===
        keccak256(AbiCoder.defaultAbiCoder().encode(["address"], [OWNER])) &&
      purpose === 1n,
  });

  for (let index = 0; index < count; index += 1) {
    const group = "watton-" + index;
    const [token, ir, irs, tir, ctr, compliance, identity] = Array.from(
      { length: 7 },
      (_, offset) => address(300 + index * 10 + offset),
    );
    const [issuance, settlement, redemption] = [1, 3, 4].map((offset) =>
      creationAddress(plan.length + offset),
    );
    const name = "WattON " + index;
    tokens.set(group, token);
    identities.set(token, identity);
    const suite = record(
      group + "-suite",
      {
        kind: "suite",
        factoryAddress: factory,
        claimIssuerAddress: claimIssuer,
        salt: group,
        name,
        symbol: "WATT",
      },
      ["ClaimIssuer", "setTREXFactory", "addTokenFactory"],
      buildSuiteDeploymentRequest({
        ...COMMON,
        factoryAddress: factory,
        claimIssuerAddress: claimIssuer,
        salt: group,
        name,
        symbol: "WATT",
      }),
      {
        securityKey: group,
        events: [
          event("TREXFactory", "TREXSuiteDeployed", factory, [
            token,
            ir,
            irs,
            tir,
            ctr,
            compliance,
            group,
          ]),
        ],
      },
    );
    const addresses = [issuance, settlement, redemption];
    for (const [step, contractName] of WORK.entries()) {
      const candidate = addresses[step];
      const business = record(
        group + "-" + contractName,
        {
          kind: "business",
          contractName,
          factoryAddress: factory,
          salt: group,
          tokenAddress: token,
        },
        [suite.operationId],
        await buildBusinessDeploymentRequest(contractName, token, OPERATOR),
        { contractAddress: candidate, securityKey: group },
      );
      setState(candidate, contractName, { token, operator: OPERATOR });
      if (contractName !== "TradeSettlement") {
        record(
          group + "-agent-" + contractName,
          {
            kind: "agent",
            contractName,
            factoryAddress: factory,
            salt: group,
            tokenAddress: token,
            contractAddress: candidate,
            deploymentTxHash: business.txHash,
          },
          [suite.operationId, business.operationId],
          buildTokenAgentRequest(token, candidate),
          {
            securityKey: group,
            events: [event("Token", "AgentAdded", token, [candidate])],
          },
        );
      }
    }
    setState(token, "Token", {
      owner: OWNER,
      onchainID: identity,
      identityRegistry: ir,
      compliance,
      decimals: 0n,
      totalSupply: 0n,
      paused: true,
      name,
      symbol: "WATT",
      isAgent: ([agent]) => [issuance, redemption].includes(agent),
    });
    setState(ir, "IdentityRegistry", {
      owner: OWNER,
      identityStorage: irs,
      issuersRegistry: tir,
      topicsRegistry: ctr,
      isAgent: ([agent]) => [token, OPERATOR].includes(agent),
    });
    setState(irs, "IdentityRegistryStorage", { owner: factory });
    setState(tir, "TrustedIssuersRegistry", {
      getTrustedIssuers: [claimIssuer],
      hasClaimTopic: true,
    });
    setState(ctr, "ClaimTopicsRegistry", { getClaimTopics: [1n] });
    setState(compliance, "ModularCompliance", {
      getTokenBound: token,
      getModules: [],
    });
  }

  const provider = {
    getNetwork: async () => ({ chainId: settings.chainId }),
    getBlock: async (tag) => {
      const number = tag === "finalized" ? settings.finalized : tag;
      return {
        number,
        hash: hash(number + (number === settings.wrongBlock ? 2000 : 1000)),
      };
    },
    getTransaction: t.mock.fn(async (value) => transactions.get(value)),
    getTransactionReceipt: async (value) => receipts.get(value),
    getCode: async (value, tag) => {
      assert.equal(tag, settings.finalized);
      return invalidCodes.has(value) ? "0x" : "0x6000";
    },
    call: async ({ to, data, blockTag }) => {
      assert.equal(blockTag, settings.finalized);
      const target = chainState.get(to);
      const contract = abi(target.name);
      const { name, args } = contract.parseTransaction({ data });
      assert.ok(Object.hasOwn(target.values, name), name);
      const value = target.values[name];
      return contract.encodeFunctionResult(name, [
        typeof value === "function" ? value(args) : value,
      ]);
    },
    getLogs: async ({ address, fromBlock, toBlock, topics }) =>
      logs.filter(
        (item) =>
          item.address === address &&
          item.blockNumber >= fromBlock &&
          item.blockNumber <= toBlock &&
          topics[0].includes(item.topics[0]),
      ),
    getSigner: sign,
    signTransaction: sign,
    send,
    broadcastTransaction: send,
  };
  t.after(() => {
    assert.equal(sign.mock.callCount(), 0);
    assert.equal(send.mock.callCount(), 0);
  });
  return {
    provider,
    plan,
    transactions,
    receipts,
    settings,
    chainState,
    tokens,
    invalidCodes,
  };
}

async function collectAll(provider, plan) {
  let journal = emptyJournal();
  for (const entry of plan)
    journal = await collectEvidence(provider, entry, journal);
  return journal;
}

const finalInput = {
  ...CHAIN,
  sourceCommit: SOURCE_COMMIT,
  securityKey: "watton-0",
};

test("uses the Java SHA-256 vector for decoded runtime bytes", () => {
  assert.equal(
    runtimeCodeHash("0x6000"),
    "0xf3df0a62b10f205b0f29768aa3d69e777154caaa179f64aabb0a4899c666b017",
  );
  for (const value of ["0x", "0x0", "0xfezz"])
    assert.throws(() => runtimeCodeHash(value), /runtime code/);
});

test("collected deployment is idempotent and preserves actual artifact provenance", async (t) => {
  const { provider, plan } = await fixture(t, 0);
  const first = await collectEvidence(provider, plan[0]);
  const record = first.operations[0];
  assert.equal(record.status, "finalized");
  assert.equal(record.contractAddress, creationAddress(0));
  assert.equal(record.nonce, "0");
  assert.equal(record.runtimeCodeHash, runtimeCodeHash("0x6000"));
  assert.notEqual(record.initcodeHash, record.runtimeCodeHash);
  assert.ok(
    record.artifact.buildInfo.every((build) =>
      /^0x[0-9a-f]{64}$/.test(build.inputSha256),
    ),
  );
  assert.equal(await collectEvidence(provider, plan[0], first), first);
  assert.equal(provider.getTransaction.mock.callCount(), 1);
  await assert.rejects(
    collectEvidence(provider, { ...plan[0], txHash: hash(999) }, first),
    /Conflicting/,
  );
  await assert.rejects(
    collectEvidence(provider, { ...plan[1], txHash: plan[0].txHash }, first),
    /Conflicting/,
  );
  assert.equal(journalStatus(first)[0].missing.length, 14);
});

test("rejects missing, failed, unfinalized, noncanonical and mismatched transactions", async (t) => {
  const data = await fixture(t, 0);
  const input = data.plan[0];
  const receipt = data.receipts.get(input.txHash);
  const transaction = data.transactions.get(input.txHash);
  for (const [change, rollback, message] of [
    [
      () => data.receipts.delete(input.txHash),
      () => data.receipts.set(input.txHash, receipt),
      /missing/,
    ],
    [() => (receipt.status = 0), () => (receipt.status = 1), /failed/],
    [
      () => (data.settings.finalized = 0),
      () => (data.settings.finalized = 200),
      /not finalized/,
    ],
    [
      () => (data.settings.wrongBlock = 1),
      () => (data.settings.wrongBlock = -1),
      /not canonical/,
    ],
    [
      () => (data.settings.chainId = 1n),
      () => (data.settings.chainId = 11155111n),
      /Sepolia/,
    ],
    [
      () => (transaction.blockHash = hash(999)),
      () => (transaction.blockHash = receipt.blockHash),
      /approved operation/,
    ],
    [
      () => (transaction.data += "00"),
      () => (transaction.data = transaction.data.slice(0, -2)),
      /approved operation/,
    ],
    [
      () => (transaction.from = OPERATOR),
      () => (transaction.from = OWNER),
      /approved operation/,
    ],
    [
      () => (receipt.contractAddress = ZeroAddress),
      () => (receipt.contractAddress = creationAddress(0)),
      /nonzero/,
    ],
    [
      () => (receipt.contractAddress = address(123)),
      () => (receipt.contractAddress = creationAddress(0)),
      /does not match Owner and nonce/,
    ],
  ]) {
    change();
    await assert.rejects(collectEvidence(data.provider, input), message);
    rollback();
  }
});

test("finalizes all 21 proofs, preserves existing issued securities and emits exact SEC-043 fields", async (t) => {
  const data = await fixture(t, 2);
  const journal = await collectAll(data.provider, data.plan);
  assert.equal(journal.operations.length, 27);
  const temporary = await mkdtempDisposable(
    join(tmpdir(), "won-final-evidence-"),
  );
  t.after(() => temporary.remove());
  const journalPath = join(temporary.path, "journal.json");
  const inputPath = join(temporary.path, "input.json");
  const manifestPath = join(temporary.path, "manifest.json");
  const brokerPath = join(temporary.path, "broker.json");
  await writeFile(journalPath, JSON.stringify(journal));
  await writeFile(inputPath, JSON.stringify(finalInput));
  const createProvider = t.mock.fn(() => data.provider);
  const errors = [];
  const options = {
    env: { BLOCKCHAIN_RPC_URL: "https://rpc.example.invalid/fake" },
    createProvider,
    stdout: () => {},
    stderr: (message) => errors.push(message),
  };
  assert.equal(
    await runEvidence(
      [
        "finalize",
        "--input",
        inputPath,
        "--journal",
        journalPath,
        "--output",
        manifestPath,
      ],
      options,
    ),
    0,
    errors.join("\n"),
  );
  const first = JSON.parse(await readFile(manifestPath, "utf8"));
  assert.equal(Object.keys(first.transactions).length, 21);
  assert.deepEqual(
    journalStatus(journal).map((scope) => scope.missing),
    [[], [], []],
  );
  const request = buildBrokerRegistrationRequest(first, "watton-0");
  const brokerArgs = [
    "broker-request",
    "--manifest",
    manifestPath,
    "--security-key",
    "watton-0",
    "--output",
    brokerPath,
  ];
  assert.equal(await runEvidence(brokerArgs, { ...options, env: {} }), 0);
  assert.equal(createProvider.mock.callCount(), 1);
  assert.deepEqual(JSON.parse(await readFile(brokerPath, "utf8")), request);
  assert.equal(await runEvidence(brokerArgs, { ...options, env: {} }), 1);
  assert.deepEqual(JSON.parse(await readFile(brokerPath, "utf8")), request);
  assert.deepEqual(Object.keys(request).sort(), [
    "contractAddresses",
    "creationTxHash",
    "factorySalt",
    "setupTxHashes",
    "tokenAddress",
  ]);
  assert.deepEqual(Object.keys(request.contractAddresses).sort(), [
    "claimTopicsRegistry",
    "compliance",
    "finalRedemption",
    "identityRegistry",
    "identityRegistryStorage",
    "initialIssuance",
    "tradeSettlement",
    "trustedIssuersRegistry",
  ]);
  assert.equal(request.setupTxHashes.length, 5);
  assert.ok(
    !Object.values(first.infrastructures.local.initialization).some((hash) =>
      request.setupTxHashes.includes(hash),
    ),
  );
  const oldToken = data.tokens.get("watton-0");
  data.chainState.get(oldToken).values.totalSupply = 10000n;
  assert.equal(
    await finalizeManifest(data.provider, finalInput, journal, first),
    first,
  );
  const second = await finalizeManifest(
    data.provider,
    { ...finalInput, securityKey: "watton-1", sourceCommit: "b".repeat(40) },
    journal,
    first,
  );
  assert.equal(Object.keys(second.transactions).length, 27);
  assert.deepEqual(second.securities["watton-0"], first.securities["watton-0"]);
  assert.deepEqual(second.infrastructures, first.infrastructures);
  const tampered = structuredClone(second);
  tampered.securities["watton-1"].business.initialIssuance =
    first.securities["watton-0"].business.initialIssuance;
  assert.throws(
    () => buildBrokerRegistrationRequest(tampered, "watton-1"),
    /mismatched/,
  );
  await assert.rejects(
    finalizeManifest(
      data.provider,
      { ...finalInput, sourceCommit: "b".repeat(40) },
      journal,
      first,
    ),
    /conflicts/,
  );
  await assert.rejects(
    finalizeManifest(
      data.provider,
      finalInput,
      {
        ...journal,
        operations: journal.operations.filter(
          (entry) => entry.operationId !== "ClaimIssuer",
        ),
      },
      first,
    ),
    /Required finalized/,
  );
  await assert.rejects(
    finalizeManifest(data.provider, finalInput, {
      ...journal,
      operations: journal.operations.filter(
        (entry) => entry.operationId !== "watton-0-agent-FinalRedemption",
      ),
    }),
    /Required finalized/,
  );
  await assert.rejects(
    finalizeManifest(
      data.provider,
      { ...finalInput, operationIds: [] },
      journal,
    ),
    /unsupported evidence fields/,
  );
});

test("rejects missing and cross-security dependencies and an inconsistent Suite event", async (t) => {
  const data = await fixture(t, 2);
  const journal = await collectAll(data.provider, data.plan.slice(0, 15));
  const suite = data.plan[15];
  const receipt = data.receipts.get(suite.txHash);
  await assert.rejects(
    collectEvidence(data.provider, { ...suite, dependsOn: [] }, journal),
    /Missing evidence dependency/,
  );
  receipt.logs = [];
  await assert.rejects(
    collectEvidence(data.provider, suite, journal),
    /event is missing/,
  );
  const token = data.tokens.get("watton-0");
  const factory = suite.request.factoryAddress;
  const actual = data.chainState.get(factory).values.getToken;
  const tokenState = data.chainState.get(token).values;
  receipt.logs = [
    {
      ...abi("TREXFactory").encodeEventLog("TREXSuiteDeployed", [
        token,
        tokenState.identityRegistry,
        address(302),
        address(303),
        address(304),
        tokenState.compliance,
        suite.request.salt,
      ]),
      address: factory,
      index: 0,
      blockNumber: receipt.blockNumber,
    },
  ];
  data.chainState.get(factory).values.getToken = () => address(999);
  await assert.rejects(
    collectEvidence(data.provider, suite, journal),
    /Token does not match/,
  );
  data.chainState.get(factory).values.getToken = actual;
  const withSuite = await collectEvidence(data.provider, suite, journal);
  await assert.rejects(
    collectEvidence(
      data.provider,
      {
        ...data.plan[16],
        securityKey: "watton-1",
      },
      withSuite,
    ),
    /Invalid or missing evidence dependency/,
  );
});
