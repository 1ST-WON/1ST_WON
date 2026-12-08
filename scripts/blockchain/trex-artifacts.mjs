import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { loadArtifact } from "./artifacts.mjs";

const ERC3643 = "npm/@erc3643org/erc-3643@4.1.3/contracts";

const ONCHAINID = "npm/@onchain-id/solidity@2.0.0/contracts";

const BUILD_INFO = fileURLToPath(
  new URL("../../contracts/artifacts/build-info/", import.meta.url),
);

const SOURCES = Object.freeze({
  Token: `${ERC3643}/token/Token.sol`,

  IdentityRegistry: `${ERC3643}/registry/implementation/IdentityRegistry.sol`,

  IdentityRegistryStorage: `${ERC3643}/registry/implementation/IdentityRegistryStorage.sol`,

  ClaimTopicsRegistry: `${ERC3643}/registry/implementation/ClaimTopicsRegistry.sol`,

  TrustedIssuersRegistry: `${ERC3643}/registry/implementation/TrustedIssuersRegistry.sol`,

  ModularCompliance: `${ERC3643}/compliance/modular/ModularCompliance.sol`,

  TREXImplementationAuthority: `${ERC3643}/proxy/authority/TREXImplementationAuthority.sol`,

  TREXFactory: `${ERC3643}/factory/TREXFactory.sol`,

  Identity: `${ONCHAINID}/Identity.sol`,

  ImplementationAuthority: `${ONCHAINID}/proxy/ImplementationAuthority.sol`,

  IdFactory: `${ONCHAINID}/factory/IdFactory.sol`,

  ClaimIssuer: `${ONCHAINID}/ClaimIssuer.sol`,
});

const BUSINESS_SOURCES = Object.freeze({
  InitialIssuance: "project/contracts/InitialIssuance.sol",
  TradeSettlement: "project/contracts/TradeSettlement.sol",
  FinalRedemption: "project/contracts/FinalRedemption.sol",
});

export function loadBusinessDeploymentArtifact(contractName) {
  if (!Object.hasOwn(BUSINESS_SOURCES, contractName)) {
    throw new Error(`Unsupported business contract: ${contractName}`);
  }

  const inputSourceName = BUSINESS_SOURCES[contractName];
  const sourceName = inputSourceName.slice("project/".length);
  const artifact = readJson(
    new URL(
      `../../contracts/artifacts/${sourceName}/${contractName}.json`,
      import.meta.url,
    ),
  );
  const buildInfoId = artifact.buildInfoId;
  if (
    artifact.contractName !== contractName ||
    artifact.sourceName !== sourceName ||
    artifact.inputSourceName !== inputSourceName ||
    typeof buildInfoId !== "string" ||
    !/^solc-0_8_17-[0-9a-f]{40}$/.test(buildInfoId)
  ) {
    throw new Error("Invalid business artifact provenance.");
  }

  const build = readJson(join(BUILD_INFO, `${buildInfoId}.json`));
  const output = readJson(join(BUILD_INFO, `${buildInfoId}.output.json`));
  const settings = build.input?.settings;
  if (
    build.id !== buildInfoId ||
    output.id !== buildInfoId ||
    build.solcVersion !== "0.8.17" ||
    settings?.evmVersion !== "london" ||
    settings.optimizer?.enabled !== true ||
    settings.optimizer.runs !== 200
  ) {
    throw new Error("Invalid business artifact compilation settings.");
  }

  const contract = output.output?.contracts?.[inputSourceName]?.[contractName];
  const bytecode = contract?.evm?.bytecode?.object;
  if (
    !Array.isArray(contract?.abi) ||
    !isDeepStrictEqual(artifact.abi, contract.abi) ||
    typeof bytecode !== "string" ||
    !/^(?:[0-9a-fA-F]{2})+$/.test(bytecode) ||
    artifact.bytecode !== `0x${bytecode}`
  ) {
    throw new Error("Business artifact does not match its build output.");
  }
  return { abi: artifact.abi, bytecode: artifact.bytecode };
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function loadTREXArtifact(contractName) {
  if (!Object.hasOwn(SOURCES, contractName)) {
    throw new Error(`Unsupported contract: ${contractName}`);
  }

  return loadArtifact(BUILD_INFO, SOURCES[contractName], contractName);
}

export function loadTREXArtifacts() {
  return Object.fromEntries(
    Object.keys(SOURCES).map((name) => [name, loadTREXArtifact(name)]),
  );
}
