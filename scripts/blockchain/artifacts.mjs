import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function validateBuild(build) {
  if (build.solcVersion !== "0.8.17") {
    throw new Error("Unexpected Solidity version.");
  }

  const settings = build.input?.settings;

  if (
    settings?.optimizer?.enabled !== true ||
    settings.optimizer.runs !== 200
  ) {
    throw new Error("Unexpected optimizer settings.");
  }

  if (settings.evmVersion !== "london") {
    throw new Error("Unexpected EVM version.");
  }
}

export function loadArtifact(buildInfoDir, sourceName, contractName) {
  const files = readdirSync(buildInfoDir)
    .filter((file) => file.endsWith(".json") && !file.endsWith(".output.json"))
    .sort();

  const matches = [];

  for (const file of files) {
    const build = readJson(join(buildInfoDir, file));

    const outputFile = join(
      buildInfoDir,
      file.replace(/\.json$/, ".output.json"),
    );

    if (!existsSync(outputFile)) {
      throw new Error("Missing build output.");
    }

    const output = readJson(outputFile);
    const contracts = output.output?.contracts ?? output.contracts;

    const contract = contracts?.[sourceName]?.[contractName];

    if (!contract) {
      continue;
    }

    validateBuild(build);

    if (!Array.isArray(contract.abi)) {
      throw new Error("Invalid contract ABI.");
    }

    const bytecode = contract.evm?.bytecode?.object;

    if (
      typeof bytecode !== "string" ||
      !/^(?:[0-9a-fA-F]{2})+$/.test(bytecode)
    ) {
      throw new Error("Invalid contract bytecode.");
    }

    matches.push({
      abi: contract.abi,
      bytecode: `0x${bytecode}`,
    });
  }

  if (matches.length === 0) {
    throw new Error(`Contract not found: ${contractName}`);
  }

  const artifact = matches[0];

  for (const match of matches.slice(1)) {
    if (!isDeepStrictEqual(artifact, match)) {
      throw new Error(`Conflicting artifacts: ${contractName}`);
    }
  }

  return artifact;
}
