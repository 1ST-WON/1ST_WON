import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadArtifact } from "./artifacts.mjs";
import { loadTREXArtifact, loadTREXArtifacts } from "./trex-artifacts.mjs";

const SOURCE = "contracts/token/Token.sol";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "trex-artifacts-"));

  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  return dir;
}

function writeBuild(
  dir,
  id,
  {
    version = "0.8.17",
    optimizer = { enabled: true, runs: 200 },
    evmVersion = "london",
    bytecode = "60006000f3",
    output = true,
  } = {},
) {
  writeFileSync(
    join(dir, `${id}.json`),
    JSON.stringify({
      solcVersion: version,
      input: {
        settings: {
          optimizer,
          evmVersion,
        },
      },
    }),
  );

  if (output) {
    writeFileSync(
      join(dir, `${id}.output.json`),
      JSON.stringify({
        output: {
          contracts: {
            [SOURCE]: {
              Token: {
                abi: [],
                evm: {
                  bytecode: {
                    object: bytecode,
                  },
                },
              },
            },
          },
        },
      }),
    );
  }
}

test("loads ABI and bytecode from a valid build", (t) => {
  const dir = fixture(t);
  writeBuild(dir, "build-a");

  const artifact = loadArtifact(dir, SOURCE, "Token");

  assert.deepEqual(artifact.abi, []);
  assert.equal(artifact.bytecode, "0x60006000f3");
});

test("rejects an unknown contract", (t) => {
  const dir = fixture(t);
  writeBuild(dir, "build-a");

  assert.throws(() => loadArtifact(dir, SOURCE, "Unknown"));
});

test("rejects empty bytecode", (t) => {
  const dir = fixture(t);
  writeBuild(dir, "build-a", { bytecode: "" });

  assert.throws(() => loadArtifact(dir, SOURCE, "Token"));
});

test("rejects an incorrect Solidity version", (t) => {
  const dir = fixture(t);
  writeBuild(dir, "build-a", { version: "0.8.20" });

  assert.throws(() => loadArtifact(dir, SOURCE, "Token"));
});

test("rejects incorrect optimizer settings", (t) => {
  const dir = fixture(t);
  writeBuild(dir, "build-a", {
    optimizer: { enabled: false, runs: 200 },
  });

  assert.throws(() => loadArtifact(dir, SOURCE, "Token"));
});

test("rejects an incorrect EVM version", (t) => {
  const dir = fixture(t);
  writeBuild(dir, "build-a", {
    evmVersion: "paris",
  });

  assert.throws(() => loadArtifact(dir, SOURCE, "Token"));
});

test("accepts identical duplicate artifacts", (t) => {
  const dir = fixture(t);

  writeBuild(dir, "build-a");
  writeBuild(dir, "build-b");

  const artifact = loadArtifact(dir, SOURCE, "Token");

  assert.equal(artifact.bytecode, "0x60006000f3");
});

test("rejects conflicting duplicate artifacts", (t) => {
  const dir = fixture(t);

  writeBuild(dir, "build-a");
  writeBuild(dir, "build-b", {
    bytecode: "60016000f3",
  });

  assert.throws(() => loadArtifact(dir, SOURCE, "Token"));
});

test("rejects missing build output", (t) => {
  const dir = fixture(t);
  writeBuild(dir, "build-a", { output: false });

  assert.throws(() => loadArtifact(dir, SOURCE, "Token"));
});

test("loads all 12 compiled TREX artifacts", () => {
  const artifacts = loadTREXArtifacts();

  assert.equal(Object.keys(artifacts).length, 12);

  for (const [name, artifact] of Object.entries(artifacts)) {
    assert.ok(Array.isArray(artifact.abi), `${name}: invalid ABI`);

    assert.ok(artifact.abi.length > 0, `${name}: empty ABI`);

    assert.match(
      artifact.bytecode,
      /^0x(?:[0-9a-fA-F]{2})+$/,
      `${name}: invalid bytecode`,
    );
  }
});

test("rejects unsupported TREX contracts", () => {
  assert.throws(
    () => loadTREXArtifact("UnknownContract"),
    /Unsupported contract/,
  );
});
