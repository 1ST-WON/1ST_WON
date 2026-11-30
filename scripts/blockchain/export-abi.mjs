import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

import { loadTREXArtifacts } from "./trex-artifacts.mjs";

const OUTPUT_DIR = fileURLToPath(
  new URL("../../contracts/abi/", import.meta.url),
);

const artifacts = loadTREXArtifacts();

mkdirSync(OUTPUT_DIR, { recursive: true });

for (const [name, artifact] of Object.entries(artifacts)) {
  const outputFile = join(OUTPUT_DIR, `${name}.json`);

  writeFileSync(
    outputFile,
    JSON.stringify(artifact.abi, null, 2) + "\n",
    "utf8",
  );

  console.log(`Exported: ${name}.json`);
}

console.log(
  `Successfully exported ${Object.keys(artifacts).length} ABI files.`,
);
