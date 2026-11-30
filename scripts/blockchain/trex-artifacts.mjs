import { fileURLToPath } from "node:url";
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
