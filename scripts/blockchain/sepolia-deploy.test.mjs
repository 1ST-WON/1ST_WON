import test from "node:test";
import assert from "node:assert/strict";

import { AbiCoder, Interface, keccak256, ZeroAddress } from "ethers";

import {
  loadBusinessDeploymentArtifact,
  loadTREXArtifact,
  loadTREXArtifacts,
} from "./trex-artifacts.mjs";

import {
  buildDeploymentRequest,
  buildInitializationRequest,
  prepareBusinessDeploymentTransaction,
  prepareDeploymentTransaction,
  prepareInitializationTransaction,
  prepareSuiteDeploymentTransaction,
  prepareTokenAgentTransaction,
} from "./sepolia-deploy.mjs";

const OWNER = "0x0000000000000000000000000000000000000001";

const AUTHORITY = "0x0000000000000000000000000000000000000002";

const ID_FACTORY = "0x0000000000000000000000000000000000000003";

const FACTORY = "0x0000000000000000000000000000000000000004";

const CONSTRUCTOR_ARGS = {
  Token: [],
  IdentityRegistry: [],
  IdentityRegistryStorage: [],
  ClaimTopicsRegistry: [],
  TrustedIssuersRegistry: [],
  ModularCompliance: [],
  TREXImplementationAuthority: [true, ZeroAddress, ZeroAddress],
  Identity: [OWNER, true],
  ImplementationAuthority: [OWNER],
  IdFactory: [AUTHORITY],
  TREXFactory: [AUTHORITY, ID_FACTORY],
  ClaimIssuer: [OWNER],
};

test("builds deployment requests for all 12 official contracts", async () => {
  // given
  const artifacts = loadTREXArtifacts();

  // when
  for (const [name, artifact] of Object.entries(artifacts)) {
    const request = await buildDeploymentRequest(name, CONSTRUCTOR_ARGS[name]);

    const iface = new Interface(artifact.abi);

    const encodedArgs = iface.encodeDeploy(CONSTRUCTOR_ARGS[name]);

    // then
    assert.equal(request.to, null);

    assert.equal(request.data, artifact.bytecode + encodedArgs.slice(2));
  }
});

test("builds deployment data without constructor arguments", async () => {
  // given
  const artifact = loadTREXArtifact("Token");

  // when
  const request = await buildDeploymentRequest("Token", []);

  // then
  assert.equal(request.to, null);
  assert.equal(request.data, artifact.bytecode);
});

test("encodes TREX Authority initialization", () => {
  // given
  const version = {
    major: 4,
    minor: 1,
    patch: 3,
  };

  const implementations = {
    tokenImplementation: "0x0000000000000000000000000000000000000011",
    ctrImplementation: "0x0000000000000000000000000000000000000012",
    irImplementation: "0x0000000000000000000000000000000000000013",
    irsImplementation: "0x0000000000000000000000000000000000000014",
    tirImplementation: "0x0000000000000000000000000000000000000015",
    mcImplementation: "0x0000000000000000000000000000000000000016",
  };

  // when
  const request = buildInitializationRequest(
    "TREXImplementationAuthority",
    AUTHORITY,
    "addAndUseTREXVersion",
    [version, implementations],
  );

  const iface = new Interface(
    loadTREXArtifact("TREXImplementationAuthority").abi,
  );

  const decoded = iface.decodeFunctionData(
    "addAndUseTREXVersion",
    request.data,
  );

  // then
  assert.equal(request.to, AUTHORITY);

  assert.equal(decoded[0].major, 4n);
  assert.equal(decoded[0].minor, 1n);
  assert.equal(decoded[0].patch, 3n);

  for (const [field, address] of Object.entries(implementations)) {
    assert.equal(decoded[1][field], address);
  }
});

test("encodes TREX Factory registration", () => {
  // given
  const iface = new Interface(
    loadTREXArtifact("TREXImplementationAuthority").abi,
  );

  // when
  const request = buildInitializationRequest(
    "TREXImplementationAuthority",
    AUTHORITY,
    "setTREXFactory",
    [FACTORY],
  );

  // then
  assert.equal(request.to, AUTHORITY);

  assert.equal(
    iface.decodeFunctionData("setTREXFactory", request.data)[0],
    FACTORY,
  );
});

test("encodes IdFactory token factory registration", () => {
  // given
  const iface = new Interface(loadTREXArtifact("IdFactory").abi);

  // when
  const request = buildInitializationRequest(
    "IdFactory",
    ID_FACTORY,
    "addTokenFactory",
    [FACTORY],
  );

  // then
  assert.equal(request.to, ID_FACTORY);

  assert.equal(
    iface.decodeFunctionData("addTokenFactory", request.data)[0],
    FACTORY,
  );
});

test("rejects unsupported deployment contracts", async () => {
  await assert.rejects(
    buildDeploymentRequest("UnknownContract", []),
    /unsupported/i,
  );
});

test("rejects incorrect constructor arguments", async () => {
  await assert.rejects(buildDeploymentRequest("TREXFactory", []));
});

test("rejects unauthorized initialization functions", () => {
  assert.throws(
    () => buildInitializationRequest("Token", FACTORY, "mint", [OWNER, 100n]),
    /unsupported/i,
  );
});

test("prepares an unsigned deployment transaction", async () => {
  // given
  const provider = {
    getNetwork: async () => ({
      chainId: 11155111n,
    }),

    getTransactionCount: async () => 3,

    getFeeData: async () => ({
      maxFeePerGas: 2000000000n,
      maxPriorityFeePerGas: 1000000000n,
    }),

    estimateGas: async () => 100000n,
  };

  // when
  const transaction = await prepareDeploymentTransaction(
    provider,
    OWNER,
    "Token",
    [],
  );

  // then
  assert.equal(transaction.chainId, "11155111");
  assert.equal(transaction.type, 2);
  assert.equal(transaction.to, null);

  assert.equal(transaction.data, loadTREXArtifact("Token").bytecode);

  assert.equal(transaction.nonce, 3);
  assert.equal(transaction.value, "0");

  assert.equal(Object.hasOwn(transaction, "signature"), false);
});

const INITIAL_VERSION = {
  major: 0,
  minor: 0,
  patch: 0,
};

const APPROVED_VERSION = {
  major: 4,
  minor: 1,
  patch: 3,
};

const IMPLEMENTATIONS = {
  tokenImplementation: "0x0000000000000000000000000000000000000011",
  ctrImplementation: "0x0000000000000000000000000000000000000012",
  irImplementation: "0x0000000000000000000000000000000000000013",
  irsImplementation: "0x0000000000000000000000000000000000000014",
  tirImplementation: "0x0000000000000000000000000000000000000015",
  mcImplementation: "0x0000000000000000000000000000000000000016",
};

function initializationProvider({
  chainId = 11155111n,
  owner = OWNER,
  reference = true,
  version = INITIAL_VERSION,
  tokenImplementation = ZeroAddress,
  registeredFactory = ZeroAddress,
  registered = false,
  contractExists = true,
} = {}) {
  const interfaces = {
    [AUTHORITY]: new Interface(
      loadTREXArtifact("TREXImplementationAuthority").abi,
    ),

    [ID_FACTORY]: new Interface(loadTREXArtifact("IdFactory").abi),

    [FACTORY]: new Interface(loadTREXArtifact("TREXFactory").abi),
  };

  return {
    getNetwork: async () => ({ chainId }),

    getCode: async () => (contractExists ? "0x6000" : "0x"),

    getTransactionCount: async () => 3,

    getFeeData: async () => ({
      maxFeePerGas: 2000000000n,
      maxPriorityFeePerGas: 1000000000n,
    }),

    estimateGas: async () => 100000n,

    call: async (transaction) => {
      const iface = interfaces[transaction.to];

      const parsed = iface.parseTransaction({
        data: transaction.data,
      });

      const values = {
        owner: [owner],
        isReferenceContract: [reference],
        getCurrentVersion: [version],
        getTokenImplementation: [tokenImplementation],
        getTREXFactory: [registeredFactory],
        isTokenFactory: [registered],
        getImplementationAuthority: [AUTHORITY],
        getContracts: [
          {
            ...IMPLEMENTATIONS,
            tokenImplementation: ZeroAddress,
            ctrImplementation: ZeroAddress,
            irImplementation: ZeroAddress,
            irsImplementation: ZeroAddress,
            tirImplementation: ZeroAddress,
            mcImplementation: ZeroAddress,
          },
        ],
      };

      if (!Object.hasOwn(values, parsed.name)) {
        throw new Error("Unexpected contract call.");
      }

      return iface.encodeFunctionResult(parsed.name, values[parsed.name]);
    },
  };
}

function prepareAuthorityInitialization(provider, version = APPROVED_VERSION) {
  return prepareInitializationTransaction(
    provider,
    OWNER,
    "TREXImplementationAuthority",
    AUTHORITY,
    "addAndUseTREXVersion",
    [version, IMPLEMENTATIONS],
  );
}

function prepareFactoryRegistration(provider) {
  return prepareInitializationTransaction(
    provider,
    OWNER,
    "TREXImplementationAuthority",
    AUTHORITY,
    "setTREXFactory",
    [FACTORY],
  );
}

function prepareIdFactoryRegistration(provider) {
  return prepareInitializationTransaction(
    provider,
    OWNER,
    "IdFactory",
    ID_FACTORY,
    "addTokenFactory",
    [FACTORY],
  );
}

test("allows first TREX Authority initialization", async () => {
  // given
  const provider = initializationProvider();

  // when
  const transaction = await prepareAuthorityInitialization(provider);

  // then
  assert.equal(transaction.to, AUTHORITY);
  assert.equal(transaction.chainId, "11155111");
  assert.equal(transaction.type, 2);
});

test("rejects initialization of an initialized Authority", async () => {
  // given
  const provider = initializationProvider({
    version: APPROVED_VERSION,
    tokenImplementation: IMPLEMENTATIONS.tokenImplementation,
  });

  // when
  // then
  await assert.rejects(
    prepareAuthorityInitialization(provider),
    /already initialized/i,
  );
});

test("rejects an unapproved TREX version", async () => {
  // given
  const provider = initializationProvider();

  // when
  // then
  await assert.rejects(
    prepareAuthorityInitialization(provider, {
      major: 5,
      minor: 0,
      patch: 0,
    }),
    /version/i,
  );
});

test("allows first TREX Factory registration", async () => {
  // given
  const provider = initializationProvider({
    version: APPROVED_VERSION,
    tokenImplementation: IMPLEMENTATIONS.tokenImplementation,
  });

  // when
  const transaction = await prepareFactoryRegistration(provider);

  // then
  assert.equal(transaction.to, AUTHORITY);
});

test("rejects replacement of an existing TREX Factory", async () => {
  // given
  const provider = initializationProvider({
    version: APPROVED_VERSION,
    tokenImplementation: IMPLEMENTATIONS.tokenImplementation,
    registeredFactory: FACTORY,
  });

  // when
  // then
  await assert.rejects(
    prepareFactoryRegistration(provider),
    /already registered/i,
  );
});

test("rejects an Authority with a different Owner", async () => {
  // given
  const provider = initializationProvider({
    owner: FACTORY,
  });

  // when
  // then
  await assert.rejects(prepareAuthorityInitialization(provider), /owner/i);
});

test("rejects a non-reference Authority", async () => {
  // given
  const provider = initializationProvider({
    reference: false,
  });

  // when
  // then
  await assert.rejects(prepareAuthorityInitialization(provider), /reference/i);
});

test("allows first IdFactory registration", async () => {
  // given
  const provider = initializationProvider();

  // when
  const transaction = await prepareIdFactoryRegistration(provider);

  // then
  assert.equal(transaction.to, ID_FACTORY);
});

test("rejects duplicate IdFactory registration", async () => {
  // given
  const provider = initializationProvider({
    registered: true,
  });

  // when
  // then
  await assert.rejects(
    prepareIdFactoryRegistration(provider),
    /already registered/i,
  );
});

test("rejects initialization on a non-Sepolia network", async () => {
  // given
  const provider = initializationProvider({
    chainId: 31337n,
  });

  // when
  // then
  await assert.rejects(prepareAuthorityInitialization(provider), /Sepolia/i);
});

test("rejects initialization of a missing contract", async () => {
  // given
  const provider = initializationProvider({
    contractExists: false,
  });

  // when
  // then
  await assert.rejects(prepareAuthorityInitialization(provider), /not found/i);
});

const OPERATOR = "0x0000000000000000000000000000000000000021";
const TOKEN = "0x0000000000000000000000000000000000000022";
const CLAIM_ISSUER = "0x0000000000000000000000000000000000000023";
const CANDIDATE = "0x0000000000000000000000000000000000000024";
const RECEIPT_HASH = "0x" + "a".repeat(64);
const BLOCK_HASH = "0x" + "b".repeat(64);
const SUITE_OPTIONS = {
  ownerAddress: OWNER,
  operatorAddress: OPERATOR,
  factoryAddress: FACTORY,
  claimIssuerAddress: CLAIM_ISSUER,
  salt: "  watt-on-001  ",
  name: "WattON Biz",
  symbol: "WATT",
};
const BUSINESS_OPTIONS = {
  ...SUITE_OPTIONS,
  tokenAddress: TOKEN,
  contractName: "InitialIssuance",
};
const AGENT_OPTIONS = {
  ...BUSINESS_OPTIONS,
  contractAddress: CANDIDATE,
  deploymentTxHash: RECEIPT_HASH,
};

const interfacesByName = new Map();

function officialInterface(contractName) {
  if (!interfacesByName.has(contractName)) {
    interfacesByName.set(
      contractName,
      new Interface(loadTREXArtifact(contractName).abi),
    );
  }
  return interfacesByName.get(contractName);
}

function businessInitcode(contractName) {
  const artifact = loadBusinessDeploymentArtifact(contractName);
  const iface = new Interface(artifact.abi);
  return artifact.bytecode + iface.encodeDeploy([TOKEN, OPERATOR]).slice(2);
}

function deploymentProvider(t, overrides = {}) {
  const contractName = overrides.contractName ?? "InitialIssuance";
  const targets = {
    [FACTORY]: "TREXFactory",
    [AUTHORITY]: "TREXImplementationAuthority",
    [ID_FACTORY]: "IdFactory",
    [TOKEN]: "Token",
    [CLAIM_ISSUER]: "ClaimIssuer",
    [CANDIDATE]: contractName,
  };
  const ownerKey = keccak256(
    AbiCoder.defaultAbiCoder().encode(["address"], [OWNER]),
  );
  const deployment = {
    hash: RECEIPT_HASH,
    blockHash: BLOCK_HASH,
    to: null,
    from: OWNER,
  };
  const estimates = [];
  const signing = t.mock.fn();
  const sending = t.mock.fn();
  const provider = {
    getNetwork: async () => ({ chainId: overrides.chainId ?? 11155111n }),
    getCode: async (address) =>
      address !== overrides.missingAddress && Object.hasOwn(targets, address)
        ? "0x6000"
        : "0x",
    getTransactionCount: async (sender, blockTag) => {
      assert.equal(sender, OWNER);
      assert.equal(blockTag, "pending");
      return 3;
    },
    getFeeData: async () => ({ maxFeePerGas: 2n, maxPriorityFeePerGas: 1n }),
    estimateGas: async (request) => {
      estimates.push(request);
      return 100000n;
    },
    call: async ({ to, data }) => {
      const iface =
        to === CANDIDATE
          ? new Interface(loadBusinessDeploymentArtifact(contractName).abi)
          : officialInterface(targets[to]);
      const { name, args } = iface.parseTransaction({ data });
      const answers = {
        [FACTORY]: {
          owner: overrides.factoryOwner ?? OWNER,
          getToken: overrides.saltToken ?? TOKEN,
          getImplementationAuthority: AUTHORITY,
          getIdFactory: ID_FACTORY,
        },
        [AUTHORITY]: {
          getCurrentVersion: overrides.version ?? APPROVED_VERSION,
          getTREXFactory: overrides.linkedFactory ?? FACTORY,
        },
        [ID_FACTORY]: { isTokenFactory: overrides.factoryRegistered ?? true },
        [CLAIM_ISSUER]: { keyHasPurpose: overrides.claimIssuerOwner ?? true },
        [TOKEN]: {
          owner: overrides.tokenOwner ?? OWNER,
          isAgent: overrides.alreadyAgent ?? false,
        },
        [CANDIDATE]: {
          token: overrides.candidateToken ?? TOKEN,
          operator: overrides.candidateOperator ?? OPERATOR,
        },
      };
      const expectedArgs = {
        getToken: [SUITE_OPTIONS.salt],
        isTokenFactory: [FACTORY],
        keyHasPurpose: [ownerKey, 1n],
        isAgent: [CANDIDATE],
      };
      assert.deepEqual(Array.from(args), expectedArgs[name] ?? []);
      assert.ok(Object.hasOwn(answers[to], name));
      return iface.encodeFunctionResult(name, [answers[to][name]]);
    },
    getTransactionReceipt: async (hash) => {
      assert.equal(hash, RECEIPT_HASH);
      return {
        ...deployment,
        contractAddress: CANDIDATE,
        blockNumber: 9,
        status: 1,
        ...overrides.receipt,
      };
    },
    getBlock: async (tag) =>
      tag === "finalized"
        ? { number: overrides.finalizedNumber ?? 10 }
        : { number: 9, hash: overrides.canonicalHash ?? BLOCK_HASH },
    getTransaction: async (hash) => {
      assert.equal(hash, RECEIPT_HASH);
      return {
        ...deployment,
        data: overrides.initcode ?? businessInitcode(contractName),
      };
    },
    getSigner: signing,
    signTransaction: signing,
    send: sending,
    broadcastTransaction: sending,
  };

  t.after(() => {
    assert.equal(signing.mock.callCount(), 0);
    assert.equal(sending.mock.callCount(), 0);
  });
  return { provider, estimates };
}

for (const contractName of [
  "InitialIssuance",
  "TradeSettlement",
  "FinalRedemption",
]) {
  test(`prepares unsigned business deployment for ${contractName}`, async (t) => {
    const { provider, estimates } = deploymentProvider(t);

    const transaction = await prepareBusinessDeploymentTransaction(provider, {
      ...BUSINESS_OPTIONS,
      contractName,
    });

    assert.equal(transaction.to, null);
    assert.equal(transaction.data, businessInitcode(contractName));
    assert.equal(transaction.chainId, "11155111");
    assert.equal(transaction.type, 2);
    assert.equal(Object.hasOwn(transaction, "signature"), false);
    assert.deepEqual(estimates, [
      { from: OWNER, to: null, data: transaction.data, value: 0n },
    ]);
  });
}

test("preserves the official artifact list and rejects unapproved business artifacts", () => {
  assert.deepEqual(
    new Set(Object.keys(loadTREXArtifacts())),
    new Set(Object.keys(CONSTRUCTOR_ARGS)),
  );
  assert.throws(() => loadTREXArtifact("InitialIssuance"), /unsupported/i);
  for (const name of [
    "TradingControls",
    "TokenCreationOperator",
    "UnknownContract",
    "Token",
  ]) {
    assert.throws(
      () => loadBusinessDeploymentArtifact(name),
      /unsupported business/i,
    );
  }
});

test("encodes the approved Suite ABI and preserves the exact salt", async (t) => {
  const { provider, estimates } = deploymentProvider(t, {
    saltToken: ZeroAddress,
  });

  const transaction = await prepareSuiteDeploymentTransaction(
    provider,
    SUITE_OPTIONS,
  );

  assert.equal(transaction.to, FACTORY);
  const { name, args } =
    officialInterface("TREXFactory").parseTransaction(transaction);
  assert.equal(name, "deployTREXSuite");
  assert.equal(args[0], SUITE_OPTIONS.salt);
  const tokenDetails = args[1];
  assert.deepEqual(
    {
      ...tokenDetails.toObject(),
      irAgents: Array.from(tokenDetails.irAgents),
      tokenAgents: Array.from(tokenDetails.tokenAgents),
      complianceModules: Array.from(tokenDetails.complianceModules),
      complianceSettings: Array.from(tokenDetails.complianceSettings),
    },
    {
      owner: OWNER,
      name: SUITE_OPTIONS.name,
      symbol: SUITE_OPTIONS.symbol,
      decimals: 0n,
      irs: ZeroAddress,
      ONCHAINID: ZeroAddress,
      irAgents: [OPERATOR],
      tokenAgents: [],
      complianceModules: [],
      complianceSettings: [],
    },
  );
  assert.deepEqual(args[2].toArray(true), [[1n], [CLAIM_ISSUER], [[1n]]]);
  assert.equal(estimates.length, 1);
});

for (const [label, overrides, options, message] of [
  ["non-Sepolia chain", { chainId: 1n }, {}, /Sepolia/],
  ["same signer roles", {}, { operatorAddress: OWNER }, /Distinct/],
  ["zero Owner", {}, { ownerAddress: ZeroAddress }, /nonzero/],
  ["wrong Factory Owner", { factoryOwner: OPERATOR }, {}, /Factory Owner/],
  ["missing Factory", { missingAddress: FACTORY }, {}, /not found/],
  ["duplicate salt", { saltToken: TOKEN }, {}, /already in use/],
  ["blank salt", {}, { salt: "   " }, /nonblank/],
  ["salt beyond 256 UTF-8 bytes", {}, { salt: "가".repeat(86) }, /256 UTF-8/],
  ["blank symbol", {}, { symbol: "" }, /name and symbol/],
  ["wrong Authority version", { version: INITIAL_VERSION }, {}, /version/],
  ["wrong Authority link", { linkedFactory: TOKEN }, {}, /Authority Factory/],
  [
    "missing IdFactory link",
    { factoryRegistered: false },
    {},
    /not registered/,
  ],
  ["wrong ClaimIssuer key", { claimIssuerOwner: false }, {}, /management key/],
]) {
  test(`rejects Suite preparation for ${label} before estimating gas`, async (t) => {
    const { provider, estimates } = deploymentProvider(t, {
      saltToken: ZeroAddress,
      ...overrides,
    });
    await assert.rejects(
      prepareSuiteDeploymentTransaction(provider, {
        ...SUITE_OPTIONS,
        ...options,
      }),
      message,
    );
    assert.equal(estimates.length, 0);
  });
}

test("rejects a business deployment for an unrelated Token or different Token Owner", async (t) => {
  for (const [overrides, message] of [
    [{ saltToken: CANDIDATE }, /Factory salt/],
    [{ tokenOwner: OPERATOR }, /Token Owner/],
  ]) {
    const { provider, estimates } = deploymentProvider(t, overrides);
    await assert.rejects(
      prepareBusinessDeploymentTransaction(provider, BUSINESS_OPTIONS),
      message,
    );
    assert.equal(estimates.length, 0);
  }
});

for (const contractName of ["InitialIssuance", "FinalRedemption"]) {
  test(`prepares the Token addAgent call for verified ${contractName}`, async (t) => {
    const { provider, estimates } = deploymentProvider(t, { contractName });
    const result = await prepareTokenAgentTransaction(provider, {
      ...AGENT_OPTIONS,
      contractName,
    });
    assert.equal(result.status, "prepared");
    assert.equal(result.transaction.to, TOKEN);
    const { name, args } = officialInterface("Token").parseTransaction(
      result.transaction,
    );
    assert.equal(name, "addAgent");
    assert.deepEqual(Array.from(args), [CANDIDATE]);
    assert.equal(estimates.length, 1);
  });
}

test("skips transaction creation for an already verified Token Agent", async (t) => {
  const { provider, estimates } = deploymentProvider(t, { alreadyAgent: true });
  provider.getTransactionCount = async () =>
    assert.fail("Must not request a nonce");
  provider.getFeeData = async () => assert.fail("Must not request fees");

  const result = await prepareTokenAgentTransaction(provider, AGENT_OPTIONS);

  assert.deepEqual(result, { status: "already-configured" });
  assert.equal(estimates.length, 0);
});

for (const [label, overrides, options, message] of [
  [
    "TradeSettlement",
    {},
    { contractName: "TradeSettlement" },
    /unsupported Token Agent/i,
  ],
  [
    "Owner address",
    {},
    { contractAddress: OWNER },
    /not found|invalid Token Agent/i,
  ],
  ["candidate without code", { missingAddress: CANDIDATE }, {}, /not found/],
  [
    "wrong receipt sender",
    { receipt: { from: OPERATOR } },
    {},
    /Owner deployment receipt/,
  ],
  [
    "wrong receipt address",
    { receipt: { contractAddress: TOKEN } },
    {},
    /Owner deployment receipt/,
  ],
  ["nonfinal receipt", { finalizedNumber: 8 }, {}, /not finalized/],
  [
    "noncanonical receipt",
    { canonicalHash: RECEIPT_HASH },
    {},
    /not canonical/,
  ],
  [
    "wrong bytecode despite granted role",
    { initcode: "0x6000", alreadyAgent: true },
    {},
    /approved initcode/,
  ],
  [
    "mismatched Token getter",
    { candidateToken: FACTORY },
    {},
    /Token or Operator mismatch/,
  ],
  [
    "mismatched Operator getter",
    { candidateOperator: OWNER },
    {},
    /Token or Operator mismatch/,
  ],
]) {
  test(`rejects Agent preparation for ${label} before estimating gas`, async (t) => {
    const { provider, estimates } = deploymentProvider(t, overrides);
    await assert.rejects(
      prepareTokenAgentTransaction(provider, { ...AGENT_OPTIONS, ...options }),
      message,
    );
    assert.equal(estimates.length, 0);
  });
}
