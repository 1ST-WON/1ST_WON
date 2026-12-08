import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { BrowserProvider, Contract } from "ethers";
import { createHardhatRuntimeEnvironment } from "hardhat/hre";
import { runEvidence } from "../../scripts/blockchain/sepolia-evidence-cli.mjs";
import { runPrepare } from "../../scripts/blockchain/sepolia-prepare.mjs";
import { loadTREXArtifact } from "../../scripts/blockchain/trex-artifacts.mjs";

const chainId = "11155111";
const infrastructureId = "hardhat-local";
const implementations = {
  tokenImplementation: "Token",
  ctrImplementation: "ClaimTopicsRegistry",
  irImplementation: "IdentityRegistry",
  irsImplementation: "IdentityRegistryStorage",
  tirImplementation: "TrustedIssuersRegistry",
  mcImplementation: "ModularCompliance",
};
const workContracts = ["InitialIssuance", "TradeSettlement", "FinalRedemption"];
const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));

test("prepares, mines and verifies a full deployment and a second suite on Hardhat", async (t) => {
  const temporary = await mkdtempDisposable(join(tmpdir(), "won-deployment-"));
  t.after(() => temporary.remove());
  const hre = await createHardhatRuntimeEnvironment({
    networks: {
      deploymentTest: {
        type: "edr-simulated",
        chainType: "l1",
        chainId: Number(chainId),
      },
    },
  });
  const connection = await hre.network.create({ network: "deploymentTest" });
  t.after(() => connection.close());
  const makeProvider = () =>
    new BrowserProvider(connection.provider, undefined, { cacheTimeout: -1 });
  const provider = makeProvider();
  t.after(() => provider.destroy());
  assert.equal((await provider.getNetwork()).chainId, BigInt(chainId));
  const owner = await provider.getSigner(0);
  const ownerAddress = await owner.getAddress();
  const operatorAddress = await (await provider.getSigner(1)).getAddress();
  assert.notEqual(ownerAddress, operatorAddress);
  const roles = { ownerAddress, operatorAddress };
  const journal = join(temporary.path, "journal.json");
  const manifest = join(temporary.path, "manifest.json");
  const input = join(temporary.path, "input.json");
  const writeInput = (data) => writeFile(input, JSON.stringify(data));
  const mined = [];
  const env = { BLOCKCHAIN_RPC_URL: "https://hardhat.example.invalid/rpc" };

  async function cli(run, args, status = 0) {
    const output = [];
    const errors = [];
    const result = await run(args, {
      env,
      createProvider: (endpoint) => {
        assert.equal(endpoint, env.BLOCKCHAIN_RPC_URL);
        assert.ok(
          ["prepare", "collect", "finalize"].includes(
            run === runPrepare ? "prepare" : args[0],
          ),
        );
        return makeProvider();
      },
      stdout: (message) => output.push(message),
      stderr: (message) => errors.push(message),
    });
    assert.equal(result, status, `${args[0]}: ${errors.join("\n")}`);
    if (status === 0) assert.deepEqual(errors, []);
    return status === 0 ? output.join("\n") : errors.join("\n");
  }

  const evidence = (command, args = [], status = 0) =>
    cli(runEvidence, [command, "--journal", journal, ...args], status);

  async function collect(proof, status = 0) {
    await writeInput(proof);
    return evidence("collect", ["--input", input], status);
  }

  async function finalize(securityKey, status = 0) {
    await writeInput({
      chainId,
      infrastructureId,
      securityKey,
      sourceCommit: "a".repeat(40),
    });
    return evidence(
      "finalize",
      ["--input", input, "--output", manifest],
      status,
    );
  }

  async function execute(
    operationId,
    kind,
    fields,
    dependsOn = [],
    securityKey,
  ) {
    const output = join(temporary.path, operationId + "-unsigned.json");
    await writeInput({ chainId, ...roles, ...fields });
    await cli(runPrepare, [kind, "--input", input, "--output", output]);
    const unsigned = await readJson(output);
    assert.equal(
      unsigned.to,
      fields.contractAddress && kind === "initialize"
        ? fields.contractAddress
        : {
            suite: fields.factoryAddress,
            agent: fields.tokenAddress,
            deploy: null,
            business: null,
          }[kind],
    );
    assert.equal(unsigned.chainId, chainId);
    const sent = await owner.sendTransaction(unsigned);
    const receipt = await sent.wait();
    assert.equal(receipt.status, 1);
    assert.equal(receipt.from, ownerAddress);
    assert.equal(receipt.to, unsigned.to);
    mined.push(receipt.hash);
    const proof = {
      chainId,
      infrastructureId,
      operationId,
      dependsOn,
      txHash: receipt.hash,
      request: { kind, ...roles, ...fields },
      ...(securityKey ? { securityKey } : {}),
    };
    return { address: receipt.contractAddress, proof };
  }

  async function record(...args) {
    const operation = await execute(...args);
    await collect(operation.proof);
    return operation;
  }

  const addresses = {};
  async function deploy(contractName, fields = {}, dependencies = []) {
    addresses[contractName] = (
      await record(
        contractName,
        "deploy",
        { contractName, ...fields },
        dependencies,
      )
    ).address;
  }
  const initialize = (contractName, functionName, args, dependencies) =>
    record(
      functionName,
      "initialize",
      {
        contractName,
        functionName,
        contractAddress: addresses[contractName],
        args,
      },
      dependencies,
    );

  for (const contractName of Object.values(implementations))
    await deploy(contractName);
  await deploy("TREXImplementationAuthority");
  const authority = addresses.TREXImplementationAuthority;
  await initialize(
    "TREXImplementationAuthority",
    "addAndUseTREXVersion",
    [
      { major: 4, minor: 1, patch: 3 },
      Object.fromEntries(
        Object.entries(implementations).map(([field, name]) => [
          field,
          addresses[name],
        ]),
      ),
    ],
    ["TREXImplementationAuthority", ...Object.values(implementations)],
  );
  await deploy("Identity");
  await deploy(
    "ImplementationAuthority",
    { implementationAddress: addresses.Identity },
    ["Identity"],
  );
  await deploy(
    "IdFactory",
    { implementationAuthorityAddress: addresses.ImplementationAuthority },
    ["ImplementationAuthority"],
  );
  await deploy(
    "TREXFactory",
    {
      implementationAuthorityAddress: authority,
      idFactoryAddress: addresses.IdFactory,
    },
    ["IdFactory", "addAndUseTREXVersion"],
  );
  await deploy("ClaimIssuer");
  const factoryAddress = addresses.TREXFactory;
  await initialize(
    "TREXImplementationAuthority",
    "setTREXFactory",
    [factoryAddress],
    ["TREXImplementationAuthority", "TREXFactory"],
  );
  await initialize(
    "IdFactory",
    "addTokenFactory",
    [factoryAddress],
    ["IdFactory", "TREXFactory"],
  );
  assert.equal(mined.length, 15);
  const factory = new Contract(
    factoryAddress,
    loadTREXArtifact("TREXFactory").abi,
    provider,
  );

  async function deploySecurity(securityKey, existing) {
    const suiteId = securityKey + "-suite";
    const salt = securityKey;
    await record(
      suiteId,
      "suite",
      {
        factoryAddress,
        claimIssuerAddress: addresses.ClaimIssuer,
        salt,
        name: securityKey,
        symbol: "WATT",
      },
      ["setTREXFactory", "addTokenFactory", "ClaimIssuer"],
      securityKey,
    );
    const tokenAddress = await factory.getToken(salt);
    const tokenFields = { factoryAddress, salt, tokenAddress };
    const business = {};
    const setup = [];
    for (const contractName of workContracts) {
      const operation = await execute(
        securityKey + "-" + contractName,
        "business",
        { ...tokenFields, contractName },
        [suiteId],
        securityKey,
      );
      if (existing && contractName === "InitialIssuance") {
        const mixed = {
          ...operation.proof,
          operationId: "mixed-securities",
          dependsOn: [existing.suiteId],
          securityKey: existing.securityKey,
          request: {
            ...operation.proof.request,
            salt: existing.securityKey,
            tokenAddress: existing.tokenAddress,
          },
        };
        const before = await readFile(journal, "utf8");
        assert.match(await collect(mixed, 1), /match|already|conflict/i);
        assert.equal(await readFile(journal, "utf8"), before);
      }
      await collect(operation.proof);
      business[contractName] = operation.address;
      setup.push(operation.proof.txHash);
      business[contractName + "Proof"] = operation.proof;
    }
    for (const contractName of ["InitialIssuance", "FinalRedemption"]) {
      const operation = await execute(
        securityKey + "-agent-" + contractName,
        "agent",
        {
          ...tokenFields,
          contractName,
          contractAddress: business[contractName],
          deploymentTxHash: business[contractName + "Proof"].txHash,
        },
        [suiteId, securityKey + "-" + contractName],
        securityKey,
      );
      if (!existing && contractName === "FinalRedemption") {
        const status = JSON.parse(await evidence("status"));
        assert.deepEqual(
          status.find((scope) => scope.securityKey === securityKey).missing,
          ["agent:FinalRedemption"],
        );
        assert.match(
          await finalize(securityKey, 1),
          /required finalized deployment evidence/i,
        );
        await assert.rejects(readFile(manifest), { code: "ENOENT" });
        await collect(operation.proof);
        const before = await readFile(journal, "utf8");
        assert.equal(await collect(operation.proof), "already-recorded");
        assert.equal(await readFile(journal, "utf8"), before);
      } else {
        await collect(operation.proof);
      }
      setup.push(operation.proof.txHash);
    }
    await finalize(securityKey);
    const broker = join(temporary.path, securityKey + "-broker.json");
    await cli(runEvidence, [
      "broker-request",
      "--manifest",
      manifest,
      "--security-key",
      securityKey,
      "--output",
      broker,
    ]);
    const saved = await readJson(manifest);
    const suite = saved.securities[securityKey].suite;
    assert.deepEqual(await readJson(broker), {
      factorySalt: salt,
      tokenAddress,
      contractAddresses: {
        identityRegistry: suite.identityRegistry.address,
        identityRegistryStorage: suite.identityRegistryStorage.address,
        trustedIssuersRegistry: suite.trustedIssuersRegistry.address,
        claimTopicsRegistry: suite.claimTopicsRegistry.address,
        compliance: suite.compliance.address,
        initialIssuance: business.InitialIssuance,
        tradeSettlement: business.TradeSettlement,
        finalRedemption: business.FinalRedemption,
      },
      creationTxHash: saved.securities[securityKey].creationTxHash,
      setupTxHashes: setup,
    });
    const token = new Contract(
      tokenAddress,
      loadTREXArtifact("Token").abi,
      provider,
    );
    assert.equal(await token.owner(), ownerAddress);
    assert.equal(await token.decimals(), 0n);
    assert.equal(await token.totalSupply(), 0n);
    assert.equal(await token.paused(), true);
    assert.equal(await token.isAgent(business.InitialIssuance), true);
    assert.equal(await token.isAgent(business.FinalRedemption), true);
    assert.equal(await token.isAgent(business.TradeSettlement), false);
    assert.equal(await token.isAgent(operatorAddress), false);
    return { securityKey, suiteId, tokenAddress, saved };
  }

  async function verifyCounts(saved, transactions, contracts) {
    assert.equal(mined.length, transactions);
    assert.equal(new Set(mined).size, transactions);
    assert.deepEqual(Object.keys(saved.transactions).sort(), [...mined].sort());
    const entries = [
      ...Object.values(saved.infrastructures[infrastructureId].contracts),
      ...Object.values(saved.securities).flatMap(({ suite, business }) => [
        ...Object.values(suite),
        ...Object.values(business),
      ]),
    ];
    assert.equal(entries.length, contracts);
    assert.equal(
      new Set(entries.map(({ address }) => address)).size,
      contracts,
    );
    const finalized = await provider.getBlock("finalized");
    for (const { address, runtimeCodeHash } of entries) {
      const code = await provider.getCode(address, finalized.number);
      assert.notEqual(code, "0x");
      assert.equal(
        runtimeCodeHash,
        "0x" +
          createHash("sha256")
            .update(Buffer.from(code.slice(2), "hex"))
            .digest("hex"),
      );
    }
  }

  const first = await deploySecurity("local-first");
  await verifyCounts(first.saved, 21, 22);
  const second = await deploySecurity("local-second", first);
  await verifyCounts(second.saved, 27, 32);
  assert.deepEqual(second.saved.infrastructures, first.saved.infrastructures);
  assert.deepEqual(
    second.saved.securities[first.securityKey],
    first.saved.securities[first.securityKey],
  );
  assert.deepEqual(
    JSON.parse(await evidence("status")).map(({ missing }) => missing),
    [[], [], []],
  );
});
