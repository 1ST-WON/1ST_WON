import {
  AbiCoder,
  ContractFactory,
  Interface,
  getAddress,
  keccak256,
  ZeroAddress,
} from "ethers";

import {
  loadBusinessDeploymentArtifact,
  loadTREXArtifact,
} from "./trex-artifacts.mjs";

import { buildUnsignedTransaction } from "./sepolia-transaction.mjs";

const INITIALIZATION_FUNCTIONS = Object.freeze({
  TREXImplementationAuthority: ["addAndUseTREXVersion", "setTREXFactory"],
  IdFactory: ["addTokenFactory"],
});

const IMPLEMENTATION_FIELDS = Object.freeze([
  "tokenImplementation",
  "ctrImplementation",
  "irImplementation",
  "irsImplementation",
  "tirImplementation",
  "mcImplementation",
]);

function isVersion(version, major, minor, patch) {
  return (
    BigInt(version.major) === BigInt(major) &&
    BigInt(version.minor) === BigInt(minor) &&
    BigInt(version.patch) === BigInt(patch)
  );
}

async function requireContract(provider, address) {
  const normalized = getAddress(address);
  if (normalized === ZeroAddress) {
    throw new Error("Required contract not found.");
  }
  const code = await provider.getCode(normalized);
  if (typeof code !== "string" || !/^0x(?:[0-9a-fA-F]{2})+$/.test(code)) {
    throw new Error("Required contract not found.");
  }

  return normalized;
}

async function readContract(
  provider,
  contractName,
  address,
  functionName,
  args = [],
) {
  const iface = new Interface(loadTREXArtifact(contractName).abi);
  return readCall(provider, iface, address, functionName, args);
}

async function readCall(provider, iface, address, functionName, args = []) {
  const result = await provider.call({
    to: address,
    data: iface.encodeFunctionData(functionName, args),
  });

  return iface.decodeFunctionResult(functionName, result)[0];
}

export async function buildDeploymentRequest(contractName, args = []) {
  return deploymentRequest(loadTREXArtifact(contractName), args);
}

async function deploymentRequest(artifact, args) {
  const factory = new ContractFactory(artifact.abi, artifact.bytecode);

  const transaction = await factory.getDeployTransaction(...args);

  return {
    to: null,
    data: transaction.data,
  };
}

export function buildBusinessDeploymentRequest(
  contractName,
  tokenAddress,
  operatorAddress,
) {
  return deploymentRequest(loadBusinessDeploymentArtifact(contractName), [
    getAddress(tokenAddress),
    getAddress(operatorAddress),
  ]);
}

export function buildInitializationRequest(
  contractName,
  contractAddress,
  functionName,
  args = [],
) {
  if (
    !Object.hasOwn(INITIALIZATION_FUNCTIONS, contractName) ||
    !INITIALIZATION_FUNCTIONS[contractName].includes(functionName)
  ) {
    throw new Error("Unsupported initialization function.");
  }

  const address = getAddress(contractAddress);

  if (address === ZeroAddress) {
    throw new Error("Invalid contract address.");
  }

  const artifact = loadTREXArtifact(contractName);

  const iface = new Interface(artifact.abi);

  return {
    to: address,
    data: iface.encodeFunctionData(functionName, args),
  };
}

export async function prepareDeploymentTransaction(
  provider,
  ownerAddress,
  contractName,
  args = [],
) {
  const request = await buildDeploymentRequest(contractName, args);

  return buildUnsignedTransaction(provider, ownerAddress, request);
}

async function validateAuthorityInitialization(
  provider,
  address,
  functionName,
  args,
) {
  const read = (name, params = []) =>
    readContract(
      provider,
      "TREXImplementationAuthority",
      address,
      name,
      params,
    );

  const reference = await read("isReferenceContract");

  if (!reference) {
    throw new Error("Reference Authority is required.");
  }

  const currentVersion = await read("getCurrentVersion");

  const tokenImplementation = await read("getTokenImplementation");

  const currentFactory = await read("getTREXFactory");

  if (functionName === "addAndUseTREXVersion") {
    const [version, implementations] = args;

    if (!isVersion(version, 4, 1, 3)) {
      throw new Error("Unsupported TREX version.");
    }

    if (
      !isVersion(currentVersion, 0, 0, 0) ||
      tokenImplementation !== ZeroAddress ||
      currentFactory !== ZeroAddress
    ) {
      throw new Error("Authority already initialized.");
    }

    const registered = await read("getContracts", [version]);

    for (const field of IMPLEMENTATION_FIELDS) {
      if (registered[field] !== ZeroAddress) {
        throw new Error("Authority version already initialized.");
      }

      await requireContract(provider, implementations[field]);
    }
  }

  if (functionName === "setTREXFactory") {
    if (
      !isVersion(currentVersion, 4, 1, 3) ||
      tokenImplementation === ZeroAddress
    ) {
      throw new Error("Authority must be initialized first.");
    }

    if (currentFactory !== ZeroAddress) {
      throw new Error("TREX Factory already registered.");
    }

    const factory = await requireContract(provider, args[0]);

    const linkedAuthority = await readContract(
      provider,
      "TREXFactory",
      factory,
      "getImplementationAuthority",
    );

    if (getAddress(linkedAuthority) !== address) {
      throw new Error("Factory Authority mismatch.");
    }
  }
}

async function validateIdFactoryInitialization(provider, address, args) {
  const factory = await requireContract(provider, args[0]);

  const registered = await readContract(
    provider,
    "IdFactory",
    address,
    "isTokenFactory",
    [factory],
  );

  if (registered) {
    throw new Error("Token Factory already registered.");
  }
}

export async function prepareInitializationTransaction(
  provider,
  ownerAddress,
  contractName,
  contractAddress,
  functionName,
  args = [],
) {
  const network = await provider.getNetwork();

  if (network.chainId !== 11155111n) {
    throw new Error("Initialization requires Sepolia.");
  }

  const owner = getAddress(ownerAddress);

  if (owner === ZeroAddress) {
    throw new Error("Invalid Owner address.");
  }

  const request = buildInitializationRequest(
    contractName,
    contractAddress,
    functionName,
    args,
  );

  await requireContract(provider, request.to);

  const actualOwner = await readContract(
    provider,
    contractName,
    request.to,
    "owner",
  );

  if (getAddress(actualOwner) !== owner) {
    throw new Error("Contract Owner mismatch.");
  }

  if (contractName === "TREXImplementationAuthority") {
    await validateAuthorityInitialization(
      provider,
      request.to,
      functionName,
      args,
    );
  }

  if (contractName === "IdFactory") {
    await validateIdFactoryInitialization(provider, request.to, args);
  }

  return buildUnsignedTransaction(provider, owner, request);
}

function signerRoles(ownerAddress, operatorAddress) {
  const owner = getAddress(ownerAddress);
  const operator = getAddress(operatorAddress);
  if (owner === ZeroAddress || operator === ZeroAddress || owner === operator) {
    throw new Error(
      "Distinct nonzero Owner and Operator addresses are required.",
    );
  }
  return { owner, operator };
}

async function requireSepolia(provider) {
  if ((await provider.getNetwork()).chainId !== 11155111n) {
    throw new Error("Transaction requires the Sepolia network.");
  }
}

function requireSalt(salt) {
  if (
    typeof salt !== "string" ||
    salt.trim() === "" ||
    Buffer.byteLength(salt, "utf8") > 256
  ) {
    throw new Error(
      "Factory salt must be nonblank and at most 256 UTF-8 bytes.",
    );
  }
}

async function ownedFactory(provider, factoryAddress, owner) {
  const factory = await requireContract(provider, factoryAddress);
  const iface = new Interface(loadTREXArtifact("TREXFactory").abi);
  const read = (name, args) => readCall(provider, iface, factory, name, args);

  if ((await read("owner")) !== owner) {
    throw new Error("Factory Owner mismatch.");
  }
  return { factory, iface, read };
}

async function ownedSuiteToken(provider, options, owner) {
  requireSalt(options.salt);
  const { read } = await ownedFactory(provider, options.factoryAddress, owner);
  const token = await requireContract(provider, options.tokenAddress);
  if ((await read("getToken", [options.salt])) !== token) {
    throw new Error("Token does not match the Factory salt.");
  }
  const iface = new Interface(loadTREXArtifact("Token").abi);
  if ((await readCall(provider, iface, token, "owner")) !== owner) {
    throw new Error("Token Owner mismatch.");
  }
  return { token, iface };
}

export async function prepareBusinessDeploymentTransaction(provider, options) {
  const { owner, operator } = signerRoles(
    options.ownerAddress,
    options.operatorAddress,
  );
  await requireSepolia(provider);
  const artifact = loadBusinessDeploymentArtifact(options.contractName);
  const { token } = await ownedSuiteToken(provider, options, owner);
  const request = await deploymentRequest(artifact, [token, operator]);
  return buildUnsignedTransaction(provider, owner, request);
}

export async function prepareSuiteDeploymentTransaction(provider, options) {
  const { owner, operator } = signerRoles(
    options.ownerAddress,
    options.operatorAddress,
  );
  requireSalt(options.salt);
  for (const value of [options.name, options.symbol]) {
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error("Token name and symbol are required.");
    }
  }
  await requireSepolia(provider);
  const { factory, iface, read } = await ownedFactory(
    provider,
    options.factoryAddress,
    owner,
  );
  if ((await read("getToken", [options.salt])) !== ZeroAddress) {
    throw new Error("Factory salt is already in use.");
  }

  const authority = await requireContract(
    provider,
    await read("getImplementationAuthority"),
  );
  const authorityInterface = new Interface(
    loadTREXArtifact("TREXImplementationAuthority").abi,
  );
  const readAuthority = (name) =>
    readCall(provider, authorityInterface, authority, name);
  if (!isVersion(await readAuthority("getCurrentVersion"), 4, 1, 3)) {
    throw new Error("Unsupported TREX version.");
  }
  if ((await readAuthority("getTREXFactory")) !== factory) {
    throw new Error("Authority Factory mismatch.");
  }

  const idFactory = await requireContract(provider, await read("getIdFactory"));
  if (
    !(await readContract(provider, "IdFactory", idFactory, "isTokenFactory", [
      factory,
    ]))
  ) {
    throw new Error("TREX Factory is not registered with IdFactory.");
  }

  const claimIssuer = await requireContract(
    provider,
    options.claimIssuerAddress,
  );
  const ownerKey = keccak256(
    AbiCoder.defaultAbiCoder().encode(["address"], [owner]),
  );
  if (
    !(await readContract(
      provider,
      "ClaimIssuer",
      claimIssuer,
      "keyHasPurpose",
      [ownerKey, 1n],
    ))
  ) {
    throw new Error("Owner is not a ClaimIssuer management key.");
  }

  return buildUnsignedTransaction(
    provider,
    owner,
    encodeSuiteRequest(iface, factory, options, owner, operator, claimIssuer),
  );
}

export function buildSuiteDeploymentRequest(options) {
  const { owner, operator } = signerRoles(
    options.ownerAddress,
    options.operatorAddress,
  );
  requireSalt(options.salt);
  return encodeSuiteRequest(
    new Interface(loadTREXArtifact("TREXFactory").abi),
    getAddress(options.factoryAddress),
    options,
    owner,
    operator,
    getAddress(options.claimIssuerAddress),
  );
}

function encodeSuiteRequest(
  iface,
  factory,
  options,
  owner,
  operator,
  claimIssuer,
) {
  const tokenDetails = {
    owner,
    name: options.name,
    symbol: options.symbol,
    decimals: 0,
    irs: ZeroAddress,
    ONCHAINID: ZeroAddress,
    irAgents: [operator],
    tokenAgents: [],
    complianceModules: [],
    complianceSettings: [],
  };
  const claimDetails = {
    claimTopics: [1n],
    issuers: [claimIssuer],
    issuerClaims: [[1n]],
  };
  return {
    to: factory,
    data: iface.encodeFunctionData("deployTREXSuite", [
      options.salt,
      tokenDetails,
      claimDetails,
    ]),
  };
}

async function requireFinalizedBusinessDeployment(
  provider,
  hash,
  candidate,
  owner,
  expectedInitcode,
) {
  if (typeof hash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(hash)) {
    throw new Error("A deployment transaction hash is required.");
  }
  const expectedHash = hash.toLowerCase();
  const receipt = await provider.getTransactionReceipt(hash);
  if (
    !receipt ||
    receipt.hash?.toLowerCase() !== expectedHash ||
    receipt.status !== 1 ||
    receipt.to !== null ||
    receipt.contractAddress !== candidate ||
    receipt.from !== owner ||
    !Number.isSafeInteger(receipt.blockNumber) ||
    receipt.blockNumber < 0 ||
    !receipt.blockHash
  ) {
    throw new Error("Invalid Owner deployment receipt.");
  }

  const finalized = await provider.getBlock("finalized");
  if (
    !Number.isSafeInteger(finalized?.number) ||
    finalized.number < receipt.blockNumber
  ) {
    throw new Error("Business deployment is not finalized.");
  }
  const canonical = await provider.getBlock(receipt.blockNumber);
  if (!canonical || canonical.hash !== receipt.blockHash) {
    throw new Error("Business deployment block is not canonical.");
  }

  const transaction = await provider.getTransaction(hash);
  if (
    !transaction ||
    transaction.hash?.toLowerCase() !== expectedHash ||
    transaction.blockHash !== receipt.blockHash ||
    transaction.from !== owner ||
    transaction.to !== null ||
    transaction.data?.toLowerCase() !== expectedInitcode.toLowerCase()
  ) {
    throw new Error(
      "Business deployment does not match the approved initcode.",
    );
  }
}

export async function prepareTokenAgentTransaction(provider, options) {
  if (!["InitialIssuance", "FinalRedemption"].includes(options.contractName)) {
    throw new Error("Unsupported Token Agent contract.");
  }
  const { owner, operator } = signerRoles(
    options.ownerAddress,
    options.operatorAddress,
  );
  await requireSepolia(provider);
  const { token, iface } = await ownedSuiteToken(provider, options, owner);
  const candidate = await requireContract(provider, options.contractAddress);
  if ([token, owner, operator].includes(candidate)) {
    throw new Error("Invalid Token Agent address.");
  }
  const artifact = loadBusinessDeploymentArtifact(options.contractName);
  const deployment = await deploymentRequest(artifact, [token, operator]);
  await requireFinalizedBusinessDeployment(
    provider,
    options.deploymentTxHash,
    candidate,
    owner,
    deployment.data,
  );
  const businessInterface = new Interface(artifact.abi);
  if (
    (await readCall(provider, businessInterface, candidate, "token")) !==
      token ||
    (await readCall(provider, businessInterface, candidate, "operator")) !==
      operator
  ) {
    throw new Error("Business contract Token or Operator mismatch.");
  }
  if (await readCall(provider, iface, token, "isAgent", [candidate])) {
    return { status: "already-configured" };
  }

  const transaction = await buildUnsignedTransaction(
    provider,
    owner,
    encodeTokenAgentRequest(iface, token, candidate),
  );
  return { status: "prepared", transaction };
}

export function buildTokenAgentRequest(tokenAddress, contractAddress) {
  return encodeTokenAgentRequest(
    new Interface(loadTREXArtifact("Token").abi),
    getAddress(tokenAddress),
    getAddress(contractAddress),
  );
}

function encodeTokenAgentRequest(iface, token, candidate) {
  return { to: token, data: iface.encodeFunctionData("addAgent", [candidate]) };
}
