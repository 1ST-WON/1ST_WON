import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import {
  AbiCoder,
  Interface,
  ZeroAddress,
  getAddress,
  getCreateAddress,
  id,
  keccak256,
} from "ethers";
import {
  buildBusinessDeploymentRequest,
  buildDeploymentRequest,
  buildInitializationRequest,
  buildSuiteDeploymentRequest,
  buildTokenAgentRequest,
} from "./sepolia-deploy.mjs";
import {
  loadBusinessDeploymentArtifact,
  loadTREXArtifact,
} from "./trex-artifacts.mjs";

export const CHAIN_ID = "11155111";
const SCHEMA = 1;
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
const INITIALIZATIONS = [
  "addAndUseTREXVersion",
  "setTREXFactory",
  "addTokenFactory",
];
const BUSINESS = ["InitialIssuance", "TradeSettlement", "FinalRedemption"];
const AGENTS = ["InitialIssuance", "FinalRedemption"];
const IMPLEMENTATIONS = [
  "tokenImplementation",
  "ctrImplementation",
  "irImplementation",
  "irsImplementation",
  "tirImplementation",
  "mcImplementation",
];
const SUITE = {
  token: "Token",
  identityRegistry: "IdentityRegistry",
  identityRegistryStorage: "IdentityRegistryStorage",
  trustedIssuersRegistry: "TrustedIssuersRegistry",
  claimTopicsRegistry: "ClaimTopicsRegistry",
  compliance: "ModularCompliance",
};
const WORK = {
  initialIssuance: "InitialIssuance",
  tradeSettlement: "TradeSettlement",
  finalRedemption: "FinalRedemption",
};
const COMPILER = {
  solidity: "0.8.17",
  evmVersion: "london",
  optimizer: { enabled: true, runs: 200 },
  erc3643: "4.1.3",
  onchainid: "2.0.0",
};

export class EvidenceError extends Error {}
function requireEvidence(condition, message) {
  if (!condition) throw new EvidenceError(message);
}

export function emptyJournal() {
  return { schemaVersion: SCHEMA, chainId: CHAIN_ID, operations: [] };
}

function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function keys(value, required, optional = []) {
  requireEvidence(
    object(value) &&
      required.every((key) => Object.hasOwn(value, key)) &&
      Object.keys(value).every((key) =>
        [...required, ...optional].includes(key),
      ),
    "Missing or unsupported evidence fields.",
  );
}

function address(value) {
  requireEvidence(
    typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value),
    "Invalid public contract or wallet address.",
  );
  const normalized = getAddress(value.toLowerCase());
  requireEvidence(
    normalized !== ZeroAddress,
    "Public addresses must be nonzero.",
  );
  return normalized;
}

function hash(value) {
  requireEvidence(
    typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value),
    "Invalid transaction or block hash.",
  );
  return value.toLowerCase();
}

function identifier(value) {
  requireEvidence(
    typeof value === "string" && /^[a-zA-Z0-9_-]{1,96}$/.test(value),
    "Invalid evidence identifier.",
  );
  return value;
}

function text(value) {
  requireEvidence(
    typeof value === "string" && value.trim() !== "",
    "Missing public text.",
  );
  return value;
}

export function runtimeCodeHash(code) {
  requireEvidence(
    typeof code === "string" && /^0x(?:[0-9a-fA-F]{2})+$/.test(code),
    "Missing or invalid runtime code.",
  );
  return (
    "0x" +
    createHash("sha256")
      .update(Buffer.from(code.slice(2), "hex"))
      .digest("hex")
  );
}

function roles(request) {
  const owner = address(request.ownerAddress);
  const operator = address(request.operatorAddress);
  requireEvidence(owner !== operator, "Owner and Operator must be distinct.");
  return { owner, operator };
}

function stepOf(request) {
  if (request.kind === "suite") return "suite";
  return request.kind + ":" + (request.functionName ?? request.contractName);
}

const INFRA_STEPS = [
  ...OFFICIAL.map((name) => "deploy:" + name),
  ...INITIALIZATIONS.map((name) => "initialize:" + name),
];
const SECURITY_STEPS = [
  "suite",
  ...BUSINESS.map((name) => "business:" + name),
  ...AGENTS.map((name) => "agent:" + name),
];

function parseRequest(value) {
  const common = ["kind", "ownerAddress", "operatorAddress"];
  const tokenFields = [
    "contractName",
    "factoryAddress",
    "salt",
    "tokenAddress",
  ];
  let fields;
  switch (value?.kind) {
    case "deploy":
      requireEvidence(
        OFFICIAL.includes(value.contractName),
        "Unsupported official contract.",
      );
      fields = [
        "contractName",
        ...({
          TREXFactory: ["implementationAuthorityAddress", "idFactoryAddress"],
          ImplementationAuthority: ["implementationAddress"],
          IdFactory: ["implementationAuthorityAddress"],
        }[value.contractName] ?? []),
      ];
      break;
    case "initialize":
      requireEvidence(
        INITIALIZATIONS.includes(value.functionName),
        "Unsupported initialization.",
      );
      fields = ["contractName", "contractAddress", "functionName", "args"];
      break;
    case "suite":
      fields = [
        "factoryAddress",
        "claimIssuerAddress",
        "salt",
        "name",
        "symbol",
      ];
      break;
    case "business":
      requireEvidence(
        BUSINESS.includes(value.contractName),
        "Unsupported business contract.",
      );
      fields = tokenFields;
      break;
    case "agent":
      requireEvidence(
        AGENTS.includes(value.contractName),
        "Unsupported Agent contract.",
      );
      fields = [...tokenFields, "contractAddress", "deploymentTxHash"];
      break;
    default:
      throw new EvidenceError("Unsupported evidence operation.");
  }
  keys(value, [...common, ...fields]);
  const request = { ...value };
  for (const field of Object.keys(request).filter((name) =>
    name.endsWith("Address"),
  )) {
    request[field] = address(request[field]);
  }
  roles(request);
  if (Object.hasOwn(request, "salt")) {
    requireEvidence(
      Buffer.byteLength(text(request.salt), "utf8") <= 256,
      "Invalid Factory salt.",
    );
  }
  if (request.kind === "suite") {
    text(request.name);
    text(request.symbol);
  }
  if (request.kind === "agent")
    request.deploymentTxHash = hash(request.deploymentTxHash);
  if (request.kind === "initialize") {
    requireEvidence(
      Array.isArray(request.args),
      "Invalid initialization arguments.",
    );
    if (request.functionName === "addAndUseTREXVersion") {
      requireEvidence(
        request.contractName === "TREXImplementationAuthority" &&
          request.args.length === 2,
        "Invalid Authority initialization.",
      );
      const [version, implementations] = request.args;
      keys(version, ["major", "minor", "patch"]);
      keys(implementations, IMPLEMENTATIONS);
      requireEvidence(
        version.major === 4 && version.minor === 1 && version.patch === 3,
        "Unsupported TREX version.",
      );
      request.args = [
        version,
        Object.fromEntries(
          IMPLEMENTATIONS.map((field) => [
            field,
            address(implementations[field]),
          ]),
        ),
      ];
    } else {
      const target =
        request.functionName === "setTREXFactory"
          ? "TREXImplementationAuthority"
          : "IdFactory";
      requireEvidence(
        request.contractName === target && request.args.length === 1,
        "Invalid Factory initialization.",
      );
      request.args = [address(request.args[0])];
    }
  }
  return request;
}

function parseInput(input) {
  keys(
    input,
    [
      "chainId",
      "operationId",
      "infrastructureId",
      "dependsOn",
      "txHash",
      "request",
    ],
    ["securityKey"],
  );
  requireEvidence(input.chainId === CHAIN_ID, "Evidence requires Sepolia.");
  const request = parseRequest(input.request);
  identifier(input.operationId);
  identifier(input.infrastructureId);
  const securityKey = INFRA_STEPS.includes(stepOf(request))
    ? null
    : identifier(input.securityKey);
  requireEvidence(
    securityKey !== null || !Object.hasOwn(input, "securityKey"),
    "Unexpected security key for an infrastructure operation.",
  );
  requireEvidence(
    Array.isArray(input.dependsOn) &&
      new Set(input.dependsOn).size === input.dependsOn.length,
    "Invalid operation dependencies.",
  );
  return {
    chainId: CHAIN_ID,
    operationId: input.operationId,
    infrastructureId: input.infrastructureId,
    securityKey,
    dependsOn: input.dependsOn.map(identifier).sort(),
    txHash: hash(input.txHash),
    request,
  };
}

function inputFromRecord(record) {
  const {
    chainId,
    operationId,
    infrastructureId,
    securityKey,
    dependsOn,
    txHash,
    request,
  } = record;
  return {
    chainId,
    operationId,
    infrastructureId,
    dependsOn,
    txHash,
    request,
    ...(securityKey === null ? {} : { securityKey }),
  };
}

export function validateJournal(journal) {
  keys(journal, ["schemaVersion", "chainId", "operations"]);
  requireEvidence(
    journal.schemaVersion === SCHEMA &&
      journal.chainId === CHAIN_ID &&
      Array.isArray(journal.operations),
    "Unsupported evidence journal.",
  );
  const ids = new Set();
  const hashes = new Set();
  const semanticSteps = new Set();
  for (const record of journal.operations) {
    keys(
      record,
      [
        "chainId",
        "operationId",
        "infrastructureId",
        "securityKey",
        "dependsOn",
        "txHash",
        "request",
        "step",
        "from",
        "to",
        "nonce",
        "transactionIndex",
        "block",
        "snapshot",
        "status",
        "runtimeCodeHash",
      ],
      ["contractAddress", "initcodeHash", "artifact", "calldata", "contracts"],
    );
    const input = parseInput(inputFromRecord(record));
    requireEvidence(
      record.step === stepOf(input.request) &&
        record.status === "finalized" &&
        record.from === input.request.ownerAddress &&
        /^\d+$/.test(record.nonce) &&
        Number.isSafeInteger(record.transactionIndex) &&
        record.transactionIndex >= 0,
      "Invalid finalized journal record.",
    );
    for (const block of [record.block, record.snapshot]) {
      requireEvidence(
        Number.isSafeInteger(block?.number) && block.number >= 0,
        "Invalid evidence block.",
      );
      hash(block.hash);
    }
    requireEvidence(
      record.snapshot.number >= record.block.number,
      "Invalid finalized journal snapshot.",
    );
    hash(record.runtimeCodeHash);
    if (record.to === null) {
      address(record.contractAddress);
      hash(record.initcodeHash);
    } else {
      address(record.to);
      requireEvidence(
        /^0x(?:[0-9a-fA-F]{2})+$/.test(record.calldata),
        "Invalid evidence calldata.",
      );
    }
    const semantic = JSON.stringify([
      input.infrastructureId,
      input.securityKey,
      stepOf(input.request),
    ]);
    requireEvidence(
      !ids.has(input.operationId) &&
        !hashes.has(input.txHash) &&
        !semanticSteps.has(semantic),
      "Evidence journal contains conflicting records.",
    );
    ids.add(input.operationId);
    hashes.add(input.txHash);
    semanticSteps.add(semantic);
  }
  return journal;
}

function checkDependencies(input, journal) {
  const request = input.request;
  const deps = input.dependsOn.map((operationId) => {
    const record = journal.operations.find(
      (item) => item.operationId === operationId,
    );
    requireEvidence(
      record &&
        record.infrastructureId === input.infrastructureId &&
        (record.securityKey === null ||
          record.securityKey === input.securityKey) &&
        record.request.ownerAddress === request.ownerAddress &&
        record.request.operatorAddress === request.operatorAddress,
      "Invalid or missing evidence dependency.",
    );
    return record;
  });
  const requireStep = (step, expectedAddress) => {
    const record = deps.find((item) => stepOf(item.request) === step);
    requireEvidence(
      record &&
        (!expectedAddress || record.contractAddress === expectedAddress),
      "Missing evidence dependency or mismatched contract address.",
    );
    return record;
  };
  const deploy = (name, expectedAddress) =>
    requireStep("deploy:" + name, expectedAddress);
  if (request.kind === "deploy") {
    if (request.contractName === "ImplementationAuthority")
      deploy("Identity", request.implementationAddress);
    if (request.contractName === "IdFactory")
      deploy("ImplementationAuthority", request.implementationAuthorityAddress);
    if (request.contractName === "TREXFactory") {
      deploy("IdFactory", request.idFactoryAddress);
      const activation = requireStep("initialize:addAndUseTREXVersion");
      requireEvidence(
        activation.request.contractAddress ===
          request.implementationAuthorityAddress,
        "Factory Authority dependency mismatch.",
      );
    }
  } else if (request.kind === "initialize") {
    deploy(request.contractName, request.contractAddress);
    if (request.functionName === "addAndUseTREXVersion") {
      IMPLEMENTATIONS.forEach((field, index) =>
        deploy(OFFICIAL[index], request.args[1][field]),
      );
    } else {
      const factory = deploy("TREXFactory", request.args[0]);
      const linked =
        request.functionName === "setTREXFactory"
          ? factory.request.implementationAuthorityAddress
          : factory.request.idFactoryAddress;
      requireEvidence(
        linked === request.contractAddress,
        "Factory initialization target mismatch.",
      );
    }
  } else if (request.kind === "suite") {
    deploy("ClaimIssuer", request.claimIssuerAddress);
    for (const step of ["setTREXFactory", "addTokenFactory"]) {
      requireEvidence(
        requireStep("initialize:" + step).request.args[0] ===
          request.factoryAddress,
        "Suite Factory dependency mismatch.",
      );
    }
  } else {
    const suite = requireStep("suite");
    requireEvidence(
      suite.request.salt === request.salt &&
        suite.request.factoryAddress === request.factoryAddress &&
        suite.contracts.token.address === request.tokenAddress,
      "Business Token dependency mismatch.",
    );
    if (request.kind === "agent") {
      const business = requireStep(
        "business:" + request.contractName,
        request.contractAddress,
      );
      requireEvidence(
        business.txHash === request.deploymentTxHash,
        "Agent deployment proof mismatch.",
      );
    }
  }
}

function officialArgs(request) {
  switch (request.contractName) {
    case "TREXImplementationAuthority":
      return [true, ZeroAddress, ZeroAddress];
    case "Identity":
      return [request.ownerAddress, true];
    case "ClaimIssuer":
      return [request.ownerAddress];
    case "ImplementationAuthority":
      return [request.implementationAddress];
    case "IdFactory":
      return [request.implementationAuthorityAddress];
    case "TREXFactory":
      return [request.implementationAuthorityAddress, request.idFactoryAddress];
    default:
      return [];
  }
}

async function expectedTransaction(request) {
  switch (request.kind) {
    case "deploy":
      return buildDeploymentRequest(
        request.contractName,
        officialArgs(request),
      );
    case "initialize":
      return buildInitializationRequest(
        request.contractName,
        request.contractAddress,
        request.functionName,
        request.args,
      );
    case "suite":
      return buildSuiteDeploymentRequest(request);
    case "business":
      return buildBusinessDeploymentRequest(
        request.contractName,
        request.tokenAddress,
        request.operatorAddress,
      );
    case "agent":
      return buildTokenAgentRequest(
        request.tokenAddress,
        request.contractAddress,
      );
  }
}

const artifactProofs = new Map();
function artifactProof(request) {
  const { contractName, kind } = request;
  const artifact =
    kind === "business"
      ? loadBusinessDeploymentArtifact(contractName)
      : loadTREXArtifact(contractName);
  const artifactBytecodeHash = runtimeCodeHash(artifact.bytecode);
  const cacheKey = contractName + ":" + artifactBytecodeHash;
  if (artifactProofs.has(cacheKey)) return artifactProofs.get(cacheKey);
  const directory = new URL(
    "../../contracts/artifacts/build-info/",
    import.meta.url,
  );
  const selectedBuildInfoId =
    kind === "business"
      ? JSON.parse(
          readFileSync(
            new URL(
              "../../contracts/artifacts/contracts/" +
                contractName +
                ".sol/" +
                contractName +
                ".json",
              import.meta.url,
            ),
          ),
        ).buildInfoId
      : null;
  const buildInfo = [];
  for (const file of readdirSync(directory)
    .filter((name) => name.endsWith(".output.json"))
    .sort()) {
    const exactId = file.slice(0, -".output.json".length);
    if (selectedBuildInfoId && exactId !== selectedBuildInfoId) continue;
    const content = readFileSync(new URL(file, directory));
    const output = JSON.parse(content);
    const matches = Object.entries(
      output.output?.contracts ?? output.contracts ?? {},
    ).filter(
      ([source, contracts]) =>
        (kind === "business"
          ? source === "project/contracts/" + contractName + ".sol"
          : source.startsWith("npm/@erc3643org/erc-3643@4.1.3/") ||
            source.startsWith("npm/@onchain-id/solidity@2.0.0/")) &&
        "0x" + contracts[contractName]?.evm?.bytecode?.object ===
          artifact.bytecode &&
        isDeepStrictEqual(contracts[contractName].abi, artifact.abi),
    );
    for (const [source] of matches) {
      const build = readFileSync(new URL(exactId + ".json", directory));
      buildInfo.push({
        id: exactId,
        source,
        inputSha256: "0x" + createHash("sha256").update(build).digest("hex"),
        outputSha256: "0x" + createHash("sha256").update(content).digest("hex"),
      });
    }
  }
  requireEvidence(
    buildInfo.length > 0,
    "Missing matching artifact build information.",
  );
  const proof = { contractName, artifactBytecodeHash, buildInfo };
  artifactProofs.set(cacheKey, proof);
  return proof;
}

async function finalizedBlock(provider) {
  requireEvidence(
    (await provider.getNetwork()).chainId === BigInt(CHAIN_ID),
    "Evidence requires Sepolia.",
  );
  const block = await provider.getBlock("finalized");
  requireEvidence(
    Number.isSafeInteger(block?.number) && block.number >= 0,
    "Finalized block unavailable.",
  );
  return { number: block.number, hash: hash(block.hash) };
}

async function canonical(provider, block) {
  const result = await provider.getBlock(block.number);
  requireEvidence(
    result &&
      result.number === block.number &&
      hash(result.hash) === block.hash,
    "Transaction or snapshot block is not canonical.",
  );
}

const interfaces = new Map();
function iface(name) {
  if (!interfaces.has(name)) {
    const artifact = BUSINESS.includes(name)
      ? loadBusinessDeploymentArtifact(name)
      : loadTREXArtifact(name);
    interfaces.set(name, new Interface(artifact.abi));
  }
  return interfaces.get(name);
}

function snapshotReader(provider, block) {
  return {
    code: async (value) =>
      runtimeCodeHash(await provider.getCode(value, block.number)),
    call: async (contract, to, method, args = []) => {
      const abi = iface(contract);
      const result = await provider.call({
        to,
        data: abi.encodeFunctionData(method, args),
        blockTag: block.number,
      });
      return abi.decodeFunctionResult(method, result)[0];
    },
  };
}

function findEvent(receipt, emitter, type, eventName) {
  const abi = iface(type);
  const selector = abi.getEvent(eventName).topicHash;
  const logs = receipt.logs.filter(
    (log) =>
      !log.removed &&
      address(log.address) === emitter &&
      log.topics[0] === selector,
  );
  requireEvidence(
    logs.length === 1,
    "Expected deployment or setup event is missing or ambiguous.",
  );
  return abi.decodeEventLog(eventName, logs[0].data, logs[0].topics);
}

async function readEvidence(provider, input, snapshot) {
  const { request, txHash } = input;
  const expected = await expectedTransaction(request);
  const [transaction, receipt] = await Promise.all([
    provider.getTransaction(txHash),
    provider.getTransactionReceipt(txHash),
  ]);
  requireEvidence(
    transaction && receipt,
    "Submitted transaction or receipt is missing.",
  );
  requireEvidence(receipt.status === 1, "Deployment transaction failed.");
  requireEvidence(
    Number.isSafeInteger(receipt.blockNumber) &&
      receipt.blockNumber >= 0 &&
      receipt.blockNumber <= snapshot.number,
    "Deployment transaction is not finalized.",
  );
  const block = { number: receipt.blockNumber, hash: hash(receipt.blockHash) };
  await canonical(provider, block);
  const to = expected.to === null ? null : address(expected.to);
  const sameTarget = (actual) =>
    to === null ? actual === null : address(actual) === to;
  requireEvidence(
    hash(receipt.hash) === txHash &&
      hash(transaction.hash) === txHash &&
      transaction.chainId === BigInt(CHAIN_ID) &&
      transaction.blockNumber === block.number &&
      hash(transaction.blockHash) === block.hash &&
      address(transaction.from) === request.ownerAddress &&
      address(receipt.from) === request.ownerAddress &&
      sameTarget(transaction.to) &&
      sameTarget(receipt.to) &&
      Number.isSafeInteger(receipt.index) &&
      receipt.index >= 0 &&
      Number.isSafeInteger(transaction.nonce) &&
      transaction.nonce >= 0 &&
      transaction.value === 0n &&
      transaction.data?.toLowerCase() === expected.data.toLowerCase(),
    "Actual transaction does not match the approved operation.",
  );
  requireEvidence(
    to === null
      ? Boolean(receipt.contractAddress)
      : receipt.contractAddress === null,
    "Unexpected contract creation receipt.",
  );
  const read = snapshotReader(provider, snapshot);
  const record = {
    ...input,
    step: stepOf(request),
    from: request.ownerAddress,
    to,
    nonce: String(transaction.nonce),
    transactionIndex: receipt.index,
    block,
    snapshot,
    status: "finalized",
  };
  if (to === null) {
    record.contractAddress = address(receipt.contractAddress);
    requireEvidence(
      record.contractAddress ===
        getCreateAddress({
          from: request.ownerAddress,
          nonce: transaction.nonce,
        }),
      "Deployment address does not match Owner and nonce.",
    );
    record.runtimeCodeHash = await read.code(record.contractAddress);
    record.initcodeHash = runtimeCodeHash(expected.data);
    record.artifact = artifactProof(request);
    if (request.kind === "business") {
      await verifyBusiness(read, request, record.contractAddress);
    }
  } else {
    record.calldata = expected.data;
    record.runtimeCodeHash = await read.code(to);
  }
  if (request.kind === "suite") {
    const args = findEvent(receipt, to, "TREXFactory", "TREXSuiteDeployed");
    requireEvidence(
      args[6].hash === id(request.salt),
      "Suite event salt mismatch.",
    );
    record.contracts = {};
    for (const [index, key] of Object.keys(SUITE).entries()) {
      const target = address(args[index]);
      record.contracts[key] = {
        address: target,
        runtimeCodeHash: await read.code(target),
      };
    }
    const token = record.contracts.token.address;
    requireEvidence(
      (await read.call("TREXFactory", to, "getToken", [request.salt])) ===
        token,
      "Suite event Token does not match Factory state.",
    );
    const identity = address(await read.call("Token", token, "onchainID"));
    const factory = address(await read.call("TREXFactory", to, "getIdFactory"));
    requireEvidence(
      (await read.call("IdFactory", factory, "getIdentity", [token])) ===
        identity,
      "Token ONCHAINID does not match IdFactory state.",
    );
    record.contracts.tokenIdentity = {
      address: identity,
      runtimeCodeHash: await read.code(identity),
    };
  }
  if (request.kind === "agent") {
    const args = findEvent(receipt, to, "Token", "AgentAdded");
    requireEvidence(
      args[0] === request.contractAddress,
      "Token Agent event address mismatch.",
    );
    await verifyBusiness(read, request, request.contractAddress);
    requireEvidence(
      await read.call("Token", to, "isAgent", [request.contractAddress]),
      "Token Agent is not active.",
    );
  }
  return record;
}

async function verifyBusiness(read, request, contractAddress) {
  requireEvidence(
    (await read.call(request.contractName, contractAddress, "token")) ===
      request.tokenAddress &&
      (await read.call(request.contractName, contractAddress, "operator")) ===
        request.operatorAddress,
    "Business contract Token or Operator mismatch.",
  );
}

export async function collectEvidence(
  provider,
  payload,
  journal = emptyJournal(),
) {
  validateJournal(journal);
  const input = parseInput(payload);
  const old = journal.operations.find(
    (item) => item.operationId === input.operationId,
  );
  if (old) {
    requireEvidence(
      isDeepStrictEqual(parseInput(inputFromRecord(old)), input),
      "Conflicting operation evidence.",
    );
    return journal;
  }
  requireEvidence(
    !journal.operations.some(
      (item) =>
        item.txHash === input.txHash ||
        (item.infrastructureId === input.infrastructureId &&
          item.securityKey === input.securityKey &&
          stepOf(item.request) === stepOf(input.request)),
    ),
    "Conflicting transaction or operation step.",
  );
  checkDependencies(input, journal);
  const snapshot = await finalizedBlock(provider);
  const record = await readEvidence(provider, input, snapshot);
  requireChronology(record, journal);
  await canonical(provider, snapshot);
  return { ...journal, operations: [...journal.operations, record] };
}

function requireChronology(record, journal) {
  for (const id of record.dependsOn) {
    const earlier = journal.operations.find((item) => item.operationId === id);
    requireEvidence(
      earlier &&
        (earlier.block.number < record.block.number ||
          (earlier.block.number === record.block.number &&
            earlier.transactionIndex < record.transactionIndex)),
      "Transaction precedes a required operation.",
    );
  }
}

function requiredRecords(journal, infrastructureId, securityKey, steps) {
  const records = journal.operations.filter(
    (item) =>
      item.infrastructureId === infrastructureId &&
      item.securityKey === securityKey,
  );
  const byStep = new Map(records.map((item) => [stepOf(item.request), item]));
  requireEvidence(
    byStep.size === steps.length && steps.every((step) => byStep.has(step)),
    "Required finalized deployment evidence is missing.",
  );
  return byStep;
}

async function verifyInfrastructure(read, contracts, init, owner) {
  const at = (name) => contracts[name].address;
  const authority = at("TREXImplementationAuthority");
  const factory = at("TREXFactory");
  const idFactory = at("IdFactory");
  for (const name of [
    "TREXImplementationAuthority",
    "TREXFactory",
    "IdFactory",
    "ImplementationAuthority",
  ]) {
    requireEvidence(
      (await read.call(name, at(name), "owner")) === owner,
      "Infrastructure Owner mismatch.",
    );
  }
  requireEvidence(
    await read.call(
      "TREXImplementationAuthority",
      authority,
      "isReferenceContract",
    ),
    "Expected a reference TREX Authority.",
  );
  const version = await read.call(
    "TREXImplementationAuthority",
    authority,
    "getCurrentVersion",
  );
  requireEvidence(
    version.major === 4n && version.minor === 1n && version.patch === 3n,
    "Unexpected active TREX version.",
  );
  const actual = await read.call(
    "TREXImplementationAuthority",
    authority,
    "getContracts",
    [version],
  );
  IMPLEMENTATIONS.forEach((field, index) => {
    requireEvidence(
      actual[field] === at(OFFICIAL[index]),
      "Active TREX implementation mismatch.",
    );
  });
  requireEvidence(
    (await read.call(
      "TREXImplementationAuthority",
      authority,
      "getTREXFactory",
    )) === factory &&
      (await read.call(
        "TREXFactory",
        factory,
        "getImplementationAuthority",
      )) === authority &&
      (await read.call("TREXFactory", factory, "getIdFactory")) === idFactory &&
      (await read.call("IdFactory", idFactory, "isTokenFactory", [factory])) &&
      (await read.call(
        "ImplementationAuthority",
        at("ImplementationAuthority"),
        "getImplementation",
      )) === at("Identity") &&
      init.get("initialize:addTokenFactory").request.contractAddress ===
        idFactory,
    "Infrastructure Factory or Authority link mismatch.",
  );
  const ownerKey = keccak256(
    AbiCoder.defaultAbiCoder().encode(["address"], [owner]),
  );
  requireEvidence(
    await read.call("ClaimIssuer", at("ClaimIssuer"), "keyHasPurpose", [
      ownerKey,
      1n,
    ]),
    "ClaimIssuer Owner management key is missing.",
  );
}

async function verifyAgentSet(provider, token, suiteBlock, snapshot, allowed) {
  const abi = iface("Token");
  const added = abi.getEvent("AgentAdded").topicHash;
  const removed = abi.getEvent("AgentRemoved").topicHash;
  const logs = await provider.getLogs({
    address: token,
    fromBlock: suiteBlock,
    toBlock: snapshot.number,
    topics: [[added, removed]],
  });
  const active = new Set();
  for (const log of [...logs].sort(
    (a, b) => a.blockNumber - b.blockNumber || a.index - b.index,
  )) {
    requireEvidence(
      !log.removed &&
        address(log.address) === token &&
        Number.isSafeInteger(log.blockNumber) &&
        log.blockNumber >= suiteBlock &&
        log.blockNumber <= snapshot.number &&
        Number.isSafeInteger(log.index) &&
        [added, removed].includes(log.topics[0]),
      "Invalid Token Agent event history.",
    );
    const type = log.topics[0] === added ? "AgentAdded" : "AgentRemoved";
    const candidate = abi.decodeEventLog(type, log.data, log.topics)[0];
    if (type === "AgentAdded") active.add(candidate);
    else active.delete(candidate);
  }
  requireEvidence(
    active.size === allowed.length && allowed.every((item) => active.has(item)),
    "Unexpected Token Agent set.",
  );
}

async function verifySecurity(
  provider,
  snapshot,
  read,
  suite,
  business,
  allowed,
) {
  const request = suite.request;
  const { ownerAddress: owner, operatorAddress: operator } = request;
  const at = (name) => suite.contracts[name].address;
  const token = at("token");
  const registry = at("identityRegistry");
  const compliance = at("compliance");
  requireEvidence(
    (await read.call("Token", token, "owner")) === owner &&
      (await read.call("IdentityRegistry", registry, "owner")) === owner &&
      (await read.call(
        "IdentityRegistryStorage",
        at("identityRegistryStorage"),
        "owner",
      )) === request.factoryAddress &&
      (await read.call("IdentityRegistry", registry, "isAgent", [operator])) &&
      (await read.call("IdentityRegistry", registry, "isAgent", [token])),
    "Suite Owner, IRS ownership or Registry Agent mismatch.",
  );
  requireEvidence(
    (await read.call("Token", token, "identityRegistry")) === registry &&
      (await read.call("Token", token, "compliance")) === compliance &&
      (await read.call("ModularCompliance", compliance, "getTokenBound")) ===
        token &&
      (await read.call("ModularCompliance", compliance, "getModules"))
        .length === 0 &&
      (await read.call("IdentityRegistry", registry, "identityStorage")) ===
        at("identityRegistryStorage") &&
      (await read.call("IdentityRegistry", registry, "issuersRegistry")) ===
        at("trustedIssuersRegistry") &&
      (await read.call("IdentityRegistry", registry, "topicsRegistry")) ===
        at("claimTopicsRegistry"),
    "Suite contract links or Compliance modules do not match.",
  );
  const topics = await read.call(
    "ClaimTopicsRegistry",
    at("claimTopicsRegistry"),
    "getClaimTopics",
  );
  const issuerRegistry = at("trustedIssuersRegistry");
  const issuers = await read.call(
    "TrustedIssuersRegistry",
    issuerRegistry,
    "getTrustedIssuers",
  );
  requireEvidence(
    topics.length === 1 &&
      topics[0] === 1n &&
      issuers.length === 1 &&
      issuers[0] === request.claimIssuerAddress &&
      (await read.call(
        "TrustedIssuersRegistry",
        issuerRegistry,
        "hasClaimTopic",
        [issuers[0], 1n],
      )),
    "Claim topic or trusted issuer mismatch.",
  );
  requireEvidence(
    (await read.call("Token", token, "decimals")) === 0n &&
      (await read.call("Token", token, "totalSupply")) === 0n &&
      (await read.call("Token", token, "paused")) === true &&
      (await read.call("Token", token, "name")) === request.name &&
      (await read.call("Token", token, "symbol")) === request.symbol,
    "Token is not in the approved pre-issuance state.",
  );
  await verifyAgentSet(provider, token, suite.block.number, snapshot, allowed);
  for (const candidate of allowed) {
    requireEvidence(
      await read.call("Token", token, "isAgent", [candidate]),
      "Expected Token Agent is missing.",
    );
  }
  for (const forbidden of [owner, operator, business.tradeSettlement.address]) {
    requireEvidence(
      !(await read.call("Token", token, "isAgent", [forbidden])),
      "A forbidden Token Agent is active.",
    );
  }
}

export function emptyManifest() {
  return {
    schemaVersion: SCHEMA,
    chainId: CHAIN_ID,
    infrastructures: {},
    securities: {},
    transactions: {},
    verification: {},
  };
}

function validateManifest(manifest) {
  keys(manifest, [
    "schemaVersion",
    "chainId",
    "infrastructures",
    "securities",
    "transactions",
    "verification",
  ]);
  requireEvidence(
    manifest.schemaVersion === SCHEMA &&
      manifest.chainId === CHAIN_ID &&
      ["infrastructures", "securities", "transactions", "verification"].every(
        (key) => object(manifest[key]),
      ),
    "Unsupported deployment manifest.",
  );
  return manifest;
}

function addOrConfirm(map, key, value) {
  requireEvidence(
    !Object.hasOwn(map, key) || isDeepStrictEqual(map[key], value),
    "Deployment manifest conflicts with existing evidence.",
  );
  return { ...map, [key]: value };
}

function contractEntry(record) {
  return {
    address: record.contractAddress,
    txHash: record.txHash,
    runtimeCodeHash: record.runtimeCodeHash,
  };
}

function commit(value) {
  requireEvidence(
    typeof value === "string" && /^[a-fA-F0-9]{40}$/.test(value),
    "A full source commit hash is required.",
  );
  return value.toLowerCase();
}

function proofComparable(record) {
  const { snapshot, artifact, ...rest } = record;
  return rest;
}

export async function finalizeManifest(
  provider,
  input,
  journal,
  existingManifest = emptyManifest(),
) {
  keys(
    input,
    ["chainId", "sourceCommit", "infrastructureId", "securityKey"],
    ["infrastructureSourceCommit"],
  );
  requireEvidence(input.chainId === CHAIN_ID, "Evidence requires Sepolia.");
  const sourceCommit = commit(input.sourceCommit);
  const infrastructureId = identifier(input.infrastructureId);
  const securityKey = identifier(input.securityKey);
  validateJournal(journal);
  validateManifest(existingManifest);
  const infrastructure = requiredRecords(
    journal,
    infrastructureId,
    null,
    INFRA_STEPS,
  );
  const security = requiredRecords(
    journal,
    infrastructureId,
    securityKey,
    SECURITY_STEPS,
  );
  const commonRecords = [...infrastructure.values()];
  const securityRecords = [...security.values()];
  const suite = security.get("suite");
  const { ownerAddress, operatorAddress, salt, name, symbol, factoryAddress } =
    suite.request;
  const infrastructureContracts = Object.fromEntries(
    OFFICIAL.map((type) => [
      type,
      contractEntry(infrastructure.get("deploy:" + type)),
    ]),
  );
  const initialization = Object.fromEntries(
    INITIALIZATIONS.map((name) => [
      name,
      infrastructure.get("initialize:" + name).txHash,
    ]),
  );
  const business = Object.fromEntries(
    Object.entries(WORK).map(([key, type]) => [
      key,
      contractEntry(security.get("business:" + type)),
    ]),
  );
  const existingInfra = Object.hasOwn(
    existingManifest.infrastructures,
    infrastructureId,
  )
    ? existingManifest.infrastructures[infrastructureId]
    : null;
  const newInfra = {
    sourceCommit: commit(
      input.infrastructureSourceCommit ??
        existingInfra?.sourceCommit ??
        sourceCommit,
    ),
    compiler: COMPILER,
    ownerAddress,
    operatorAddress,
    contracts: infrastructureContracts,
    initialization,
  };
  const candidate = {
    infrastructureId,
    sourceCommit,
    compiler: COMPILER,
    ownerAddress,
    operatorAddress,
    factoryAddress,
    salt,
    name,
    symbol,
    suite: suite.contracts,
    creationTxHash: suite.txHash,
    business,
    agents: Object.fromEntries(
      AGENTS.map((type) => [type, security.get("agent:" + type).txHash]),
    ),
  };
  requireEvidence(
    !Object.entries(existingManifest.securities).some(
      ([key, value]) =>
        key !== securityKey &&
        value.factoryAddress === factoryAddress &&
        value.salt === salt,
    ),
    "Factory salt already exists in the manifest.",
  );
  const infrastructures = addOrConfirm(
    existingManifest.infrastructures,
    infrastructureId,
    newInfra,
  );
  const securities = addOrConfirm(
    existingManifest.securities,
    securityKey,
    candidate,
  );
  let transactions = existingManifest.transactions;
  for (const record of [...commonRecords, ...securityRecords]) {
    transactions = addOrConfirm(transactions, record.txHash, record);
  }
  if (Object.hasOwn(existingManifest.securities, securityKey)) {
    buildBrokerRegistrationRequest(existingManifest, securityKey);
    return existingManifest;
  }

  const snapshot = await finalizedBlock(provider);
  const read = snapshotReader(provider, snapshot);
  for (const record of [...commonRecords, ...securityRecords]) {
    const approvedInput = parseInput(inputFromRecord(record));
    requireEvidence(
      approvedInput.request.ownerAddress === ownerAddress &&
        approvedInput.request.operatorAddress === operatorAddress,
      "Evidence participant mismatch.",
    );
    checkDependencies(approvedInput, journal);
    requireChronology(record, journal);
    await canonical(provider, record.snapshot);
    const confirmed = await readEvidence(provider, approvedInput, snapshot);
    requireEvidence(
      isDeepStrictEqual(proofComparable(record), proofComparable(confirmed)) &&
        (!confirmed.artifact ||
          (record.artifact?.artifactBytecodeHash ===
            confirmed.artifact.artifactBytecodeHash &&
            Array.isArray(record.artifact.buildInfo) &&
            record.artifact.buildInfo.some((build) =>
              confirmed.artifact.buildInfo.some((current) =>
                isDeepStrictEqual(build, current),
              ),
            ))),
      "Stored evidence differs from finalized chain state or build provenance.",
    );
  }
  await verifyInfrastructure(
    read,
    infrastructureContracts,
    infrastructure,
    ownerAddress,
  );
  await verifySecurity(provider, snapshot, read, suite, business, [
    business.initialIssuance.address,
    business.finalRedemption.address,
  ]);
  await canonical(provider, snapshot);
  const manifest = {
    ...existingManifest,
    infrastructures,
    securities,
    transactions,
    verification: { ...existingManifest.verification, [securityKey]: snapshot },
  };
  buildBrokerRegistrationRequest(manifest, securityKey);
  return manifest;
}

export function buildBrokerRegistrationRequest(manifest, securityKey) {
  validateManifest(manifest);
  identifier(securityKey);
  const security =
    Object.hasOwn(manifest.securities, securityKey) &&
    manifest.securities[securityKey];
  const verification =
    Object.hasOwn(manifest.verification, securityKey) &&
    manifest.verification[securityKey];
  requireEvidence(
    security &&
      verification &&
      Number.isSafeInteger(verification.number) &&
      verification.number >= 0 &&
      /^0x[0-9a-f]{64}$/.test(verification.hash) &&
      Object.hasOwn(manifest.infrastructures, security.infrastructureId),
    "Verified security evidence is missing.",
  );
  const infra = manifest.infrastructures[security.infrastructureId];
  function recorded(txHash, step, scope) {
    const ref = hash(txHash);
    const entry =
      Object.hasOwn(manifest.transactions, ref) && manifest.transactions[ref];
    requireEvidence(
      entry &&
        entry.txHash === ref &&
        entry.status === "finalized" &&
        entry.securityKey === scope &&
        entry.infrastructureId === security.infrastructureId &&
        entry.request?.ownerAddress === security.ownerAddress &&
        entry.request?.operatorAddress === security.operatorAddress &&
        stepOf(entry.request) === step,
      "Manifest transaction proof is missing or mismatched.",
    );
    return entry;
  }
  for (const name of OFFICIAL) {
    const entry = infra.contracts?.[name];
    requireEvidence(
      entry &&
        recorded(entry.txHash, "deploy:" + name, null).contractAddress ===
          entry.address,
      "Manifest infrastructure deployment proof is missing or mismatched.",
    );
  }
  for (const name of INITIALIZATIONS)
    recorded(infra.initialization?.[name], "initialize:" + name, null);
  const creation = recorded(security.creationTxHash, "suite", securityKey);
  requireEvidence(
    creation.request.salt === security.salt &&
      creation.to === security.factoryAddress &&
      isDeepStrictEqual(creation.contracts, security.suite),
    "Suite proof does not match the security.",
  );
  const token = address(security.suite.token.address);
  const contractAddresses = {};
  for (const field of Object.keys(SUITE).filter((key) => key !== "token")) {
    contractAddresses[field] = address(security.suite[field]?.address);
  }
  const setupTxHashes = [];
  for (const [field, type] of Object.entries(WORK)) {
    const contract = security.business?.[field];
    const entry = recorded(contract?.txHash, "business:" + type, securityKey);
    const target = address(contract.address);
    requireEvidence(
      entry.contractAddress === target &&
        entry.request.tokenAddress === token &&
        entry.request.salt === security.salt &&
        entry.request.factoryAddress === security.factoryAddress,
      "Business deployment proof does not match the security.",
    );
    contractAddresses[field] = target;
    setupTxHashes.push(entry.txHash);
  }
  for (const [type, field] of [
    ["InitialIssuance", "initialIssuance"],
    ["FinalRedemption", "finalRedemption"],
  ]) {
    const agent = recorded(
      security.agents?.[type],
      "agent:" + type,
      securityKey,
    );
    requireEvidence(
      agent.to === token &&
        agent.request.contractAddress === contractAddresses[field] &&
        agent.request.deploymentTxHash === security.business[field].txHash,
      "Token Agent proof does not match the security.",
    );
    setupTxHashes.push(agent.txHash);
  }
  requireEvidence(
    new Set([creation.txHash, ...setupTxHashes]).size === 6,
    "Duplicate security transaction proofs.",
  );
  return {
    factorySalt: security.salt,
    tokenAddress: token,
    contractAddresses,
    creationTxHash: creation.txHash,
    setupTxHashes,
  };
}

export function journalStatus(journal) {
  validateJournal(journal);
  const scopes = new Map();
  for (const record of journal.operations) {
    const key = JSON.stringify([record.infrastructureId, record.securityKey]);
    if (!scopes.has(key)) scopes.set(key, []);
    scopes.get(key).push(record);
  }
  return [...scopes.values()].map((records) => {
    const { infrastructureId, securityKey } = records[0];
    const completed = records.map(({ operationId, step, txHash }) => ({
      operationId,
      step,
      txHash,
    }));
    return {
      infrastructureId,
      securityKey,
      completed,
      missing: (securityKey === null ? INFRA_STEPS : SECURITY_STEPS).filter(
        (step) => !completed.some((item) => item.step === step),
      ),
    };
  });
}
