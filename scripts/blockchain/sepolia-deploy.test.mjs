import test from "node:test";
import assert from "node:assert/strict";

import { Interface, ZeroAddress } from "ethers";

import { loadTREXArtifact, loadTREXArtifacts } from "./trex-artifacts.mjs";

import {
  buildDeploymentRequest,
  buildInitializationRequest,
  prepareDeploymentTransaction,
  prepareInitializationTransaction,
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
