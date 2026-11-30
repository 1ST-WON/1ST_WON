import { ContractFactory, Interface, getAddress, ZeroAddress } from "ethers";

import { loadTREXArtifact } from "./trex-artifacts.mjs";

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

  if (
    normalized === ZeroAddress ||
    (await provider.getCode(normalized)) === "0x"
  ) {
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
  const artifact = loadTREXArtifact(contractName);

  const iface = new Interface(artifact.abi);

  const result = await provider.call({
    to: address,
    data: iface.encodeFunctionData(functionName, args),
  });

  return iface.decodeFunctionResult(functionName, result)[0];
}

export async function buildDeploymentRequest(contractName, args = []) {
  const artifact = loadTREXArtifact(contractName);

  const factory = new ContractFactory(artifact.abi, artifact.bytecode);

  const transaction = await factory.getDeployTransaction(...args);

  return {
    to: null,
    data: transaction.data,
  };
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
