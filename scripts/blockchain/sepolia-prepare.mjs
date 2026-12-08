import { randomUUID } from "node:crypto";
import { link, open, readFile, unlink } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const CHAIN_ID = "11155111";
const ZERO_ADDRESS = "0x" + "0".repeat(40);
const COMMON_FIELDS = ["chainId", "ownerAddress", "operatorAddress"];
const TOKEN_FIELDS = ["factoryAddress", "salt", "tokenAddress", "contractName"];
const BUSINESS_CONTRACTS = [
  "InitialIssuance",
  "TradeSettlement",
  "FinalRedemption",
];
const DEPLOY_FIELDS = {
  Token: [],
  IdentityRegistry: [],
  IdentityRegistryStorage: [],
  ClaimTopicsRegistry: [],
  TrustedIssuersRegistry: [],
  ModularCompliance: [],
  TREXImplementationAuthority: [],
  TREXFactory: ["implementationAuthorityAddress", "idFactoryAddress"],
  Identity: [],
  ImplementationAuthority: ["implementationAddress"],
  IdFactory: ["implementationAuthorityAddress"],
  ClaimIssuer: [],
};
const INITIALIZATIONS = {
  TREXImplementationAuthority: ["addAndUseTREXVersion", "setTREXFactory"],
  IdFactory: ["addTokenFactory"],
};
const IMPLEMENTATION_FIELDS = [
  "tokenImplementation",
  "ctrImplementation",
  "irImplementation",
  "irsImplementation",
  "tirImplementation",
  "mcImplementation",
];
const COMMAND_FIELDS = {
  initialize: ["contractName", "contractAddress", "functionName", "args"],
  suite: ["factoryAddress", "claimIssuerAddress", "salt", "name", "symbol"],
  business: TOKEN_FIELDS,
  agent: [...TOKEN_FIELDS, "contractAddress", "deploymentTxHash"],
};
const USAGE =
  "Usage: pnpm ct:prepare <deploy|initialize|suite|business|agent> --input <file> --output <file>";
const SAFE_HELPER_ERRORS = new Set([
  "Transaction requires the Sepolia network.",
  "Initialization requires Sepolia.",
  "Required contract not found.",
  "Factory Owner mismatch.",
  "Token Owner mismatch.",
  "Contract Owner mismatch.",
  "Unsupported TREX version.",
  "Authority Factory mismatch.",
  "Factory Authority mismatch.",
  "Authority already initialized.",
  "Authority version already initialized.",
  "Authority must be initialized first.",
  "TREX Factory already registered.",
  "Token Factory already registered.",
  "TREX Factory is not registered with IdFactory.",
  "Owner is not a ClaimIssuer management key.",
  "Factory salt is already in use.",
  "Token does not match the Factory salt.",
  "Invalid Owner deployment receipt.",
  "Business deployment is not finalized.",
  "Business deployment block is not canonical.",
  "Business deployment does not match the approved initcode.",
  "Business contract Token or Operator mismatch.",
  "Invalid Token Agent address.",
  "Reference Authority is required.",
  "Invalid EIP-1559 fee data.",
  "Invalid gas limit.",
]);

class PrepareError extends Error {}

function readCommand(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      options: { input: { type: "string" }, output: { type: "string" } },
      allowPositionals: true,
      tokens: true,
    });
  } catch {
    throw new PrepareError(USAGE);
  }
  const { values, positionals, tokens } = parsed;
  const [command] = positionals;
  if (
    positionals.length !== 1 ||
    (command !== "deploy" && !Object.hasOwn(COMMAND_FIELDS, command)) ||
    !values.input?.trim() ||
    !values.output?.trim() ||
    tokens.filter((token) => token.kind === "option").length !== 2 ||
    tokens.some((token) => token.kind === "option-terminator")
  ) {
    throw new PrepareError(USAGE);
  }
  return {
    command,
    inputPath: resolve(values.input),
    outputPath: resolve(values.output),
  };
}

async function readInput(path) {
  let source;
  try {
    source = (await readFile(path, "utf8")).replace(/^\uFEFF/, "");
  } catch {
    throw new PrepareError("Could not read the public input JSON.");
  }
  let input;
  try {
    input = JSON.parse(source);
  } catch {
    throw new PrepareError("Input must be valid JSON.");
  }

  const containers = [];
  let previous;
  for (const [token] of source.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\]:,]/g)) {
    if (token === "{") {
      containers.push(new Set());
    } else if (token === "[") {
      containers.push(null);
    } else if (token === "}" || token === "]") {
      containers.pop();
    } else if (token === ":") {
      const keys = containers.at(-1);
      const key = JSON.parse(previous);
      if (keys.has(key)) {
        throw new PrepareError("Input JSON contains a duplicate key.");
      }
      keys.add(key);
    }
    previous = token;
  }
  return input;
}

function requireFields(input, fields) {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).length !== fields.length ||
    fields.some((field) => !Object.hasOwn(input, field))
  ) {
    throw new PrepareError("Input contains missing or unsupported fields.");
  }
}

function normalizeAddress(value, getAddress) {
  let normalized;
  try {
    normalized = getAddress(value);
  } catch {
    throw new PrepareError("Input contains an invalid public address.");
  }
  if (normalized === ZERO_ADDRESS) {
    throw new PrepareError("Public addresses must be nonzero.");
  }
  return normalized;
}

function nonblank(value) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new PrepareError("Required text fields must be nonblank.");
  }
}

function deploymentArgs(input, address) {
  switch (input.contractName) {
    case "TREXImplementationAuthority":
      return [true, ZERO_ADDRESS, ZERO_ADDRESS];
    case "Identity":
      return [input.ownerAddress, true];
    case "ClaimIssuer":
      return [input.ownerAddress];
    default:
      return DEPLOY_FIELDS[input.contractName].map((field) =>
        address(input[field]),
      );
  }
}

function initializationArgs(input, address) {
  if (
    !Object.hasOwn(INITIALIZATIONS, input.contractName) ||
    !INITIALIZATIONS[input.contractName].includes(input.functionName) ||
    !Array.isArray(input.args)
  ) {
    throw new PrepareError("Unsupported initialization or invalid arguments.");
  }
  if (
    input.functionName === "addAndUseTREXVersion" &&
    input.args.length === 2
  ) {
    const [version, implementations] = input.args;
    requireFields(version, ["major", "minor", "patch"]);
    requireFields(implementations, IMPLEMENTATION_FIELDS);
    if (
      Object.values(version).some(
        (value) => !Number.isSafeInteger(value) || value < 0,
      )
    ) {
      throw new PrepareError("Version fields must be nonnegative integers.");
    }
    IMPLEMENTATION_FIELDS.forEach((field) => address(implementations[field]));
    return input.args;
  }
  if (
    input.functionName !== "addAndUseTREXVersion" &&
    input.args.length === 1
  ) {
    return [address(input.args[0])];
  }
  throw new PrepareError("Unsupported initialization or invalid arguments.");
}

function selectOperation(command, input, getAddress, helpers) {
  const address = (value) => normalizeAddress(value, getAddress);
  let fields = COMMAND_FIELDS[command];
  if (command === "deploy") {
    if (!Object.hasOwn(DEPLOY_FIELDS, input?.contractName)) {
      throw new PrepareError("Unsupported official deployment contract.");
    }
    fields = ["contractName", ...DEPLOY_FIELDS[input.contractName]];
  }
  requireFields(input, [...COMMON_FIELDS, ...fields]);
  if (input.chainId !== CHAIN_ID) {
    throw new PrepareError('Input chainId must be "11155111".');
  }
  const owner = address(input.ownerAddress);
  const operator = address(input.operatorAddress);
  if (owner === operator) {
    throw new PrepareError("Owner and Operator must be distinct.");
  }
  const options = { ...input, ownerAddress: owner, operatorAddress: operator };

  if (command === "deploy") {
    const args = deploymentArgs(options, address);
    return {
      owner,
      prepare: (provider) =>
        helpers.prepareDeploymentTransaction(
          provider,
          owner,
          options.contractName,
          args,
        ),
    };
  }
  if (command === "initialize") {
    const target = address(options.contractAddress);
    const args = initializationArgs(options, address);
    return {
      owner,
      prepare: (provider) =>
        helpers.prepareInitializationTransaction(
          provider,
          owner,
          options.contractName,
          target,
          options.functionName,
          args,
        ),
    };
  }

  address(options.factoryAddress);
  nonblank(options.salt);
  if (Buffer.byteLength(options.salt, "utf8") > 256) {
    throw new PrepareError("Factory salt must be at most 256 UTF-8 bytes.");
  }
  if (command === "suite") {
    address(options.claimIssuerAddress);
    nonblank(options.name);
    nonblank(options.symbol);
    return {
      owner,
      prepare: (provider) =>
        helpers.prepareSuiteDeploymentTransaction(provider, options),
    };
  }

  address(options.tokenAddress);
  if (!BUSINESS_CONTRACTS.includes(options.contractName)) {
    throw new PrepareError("Unsupported business contract.");
  }
  if (command === "business") {
    return {
      owner,
      prepare: (provider) =>
        helpers.prepareBusinessDeploymentTransaction(provider, options),
    };
  }
  if (options.contractName === "TradeSettlement") {
    throw new PrepareError("Unsupported Token Agent contract.");
  }
  address(options.contractAddress);
  if (
    typeof options.deploymentTxHash !== "string" ||
    !/^0x[0-9a-fA-F]{64}$/.test(options.deploymentTxHash)
  ) {
    throw new PrepareError(
      "Input contains an invalid deployment transaction hash.",
    );
  }
  return {
    owner,
    prepare: (provider) =>
      helpers.prepareTokenAgentTransaction(provider, options),
  };
}

function rpcEndpoint(env) {
  const url = URL.parse(env.BLOCKCHAIN_RPC_URL ?? "");
  if (
    url?.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.hash
  ) {
    return url.href;
  }
  throw new PrepareError(
    "Set BLOCKCHAIN_RPC_URL to an HTTPS endpoint in the execution shell.",
  );
}

async function stableNonce(provider, owner) {
  let counts;
  try {
    counts = await Promise.all(
      ["pending", "latest", "finalized"].map((tag) =>
        provider.getTransactionCount(owner, tag),
      ),
    );
  } catch {
    throw new PrepareError("Could not verify the Owner nonce.");
  }
  const pending = counts[0];
  if (
    !Number.isSafeInteger(pending) ||
    pending < 0 ||
    counts.some((count) => count !== pending)
  ) {
    throw new PrepareError(
      "Owner has an unconfirmed transaction or inconsistent nonce.",
    );
  }
  return pending;
}

function readOnlyProvider(provider, owner) {
  return {
    getNetwork: () => provider.getNetwork(),
    getCode: (value) => provider.getCode(value),
    call: (request) => provider.call(request),
    getBlock: (tag) => provider.getBlock(tag),
    getTransaction: (hash) => provider.getTransaction(hash),
    getTransactionReceipt: (hash) => provider.getTransactionReceipt(hash),
    getFeeData: () => provider.getFeeData(),
    estimateGas: (request) => provider.estimateGas(request),
    getTransactionCount: (sender, tag) => {
      if (sender !== owner || tag !== "pending") {
        throw new PrepareError("Unexpected nonce request.");
      }
      return stableNonce(provider, owner);
    },
  };
}

async function publish(outputPath, transaction, beforePublish) {
  const tempPath = join(
    dirname(outputPath),
    `.${basename(outputPath)}.${randomUUID()}.tmp`,
  );
  let created = false;
  try {
    const handle = await open(tempPath, "wx", 0o600);
    created = true;
    try {
      await handle.writeFile(
        JSON.stringify(transaction, null, 2) + "\n",
        "utf8",
      );
    } finally {
      await handle.close();
    }
    await beforePublish();
    await link(tempPath, outputPath);
  } catch (error) {
    if (error instanceof PrepareError) throw error;
    if (error.code === "EEXIST") {
      throw new PrepareError("Output already exists; it was not overwritten.");
    }
    throw new PrepareError("Could not save the unsigned transaction.");
  } finally {
    if (created) await unlink(tempPath);
  }
}

export async function runPrepare(
  argv,
  {
    env = process.env,
    createProvider,
    stdout = console.log,
    stderr = console.error,
  } = {},
) {
  let provider;
  try {
    if (
      [env.NODE_DEBUG, env.NODE_DEBUG_NATIVE, env.NODE_OPTIONS].some((value) =>
        value?.trim(),
      ) ||
      process.execArgv.some((arg) =>
        /^--inspect(?:-(?:brk|wait))?(?:=|$)/.test(arg),
      )
    ) {
      throw new PrepareError(
        "Disable Node diagnostics before preparing a transaction.",
      );
    }
    const { command, inputPath, outputPath } = readCommand(argv);
    const input = await readInput(inputPath);
    const ethers = await import("ethers");
    const helpers = await import("./sepolia-deploy.mjs");
    const { owner, prepare } = selectOperation(
      command,
      input,
      ethers.getAddress,
      helpers,
    );
    const endpoint = rpcEndpoint(env);
    provider = createProvider
      ? createProvider(endpoint)
      : new ethers.JsonRpcProvider(endpoint, undefined, { cacheTimeout: -1 });
    if ((await provider.getNetwork()).chainId !== BigInt(CHAIN_ID)) {
      throw new PrepareError("Transaction requires the Sepolia network.");
    }
    const result = await prepare(readOnlyProvider(provider, owner));
    if (result.status === "already-configured") {
      stdout("already-configured");
      return 0;
    }
    const transaction = result.transaction ?? result;
    await publish(outputPath, transaction, async () => {
      if ((await stableNonce(provider, owner)) !== transaction.nonce) {
        throw new PrepareError(
          "Owner nonce changed; prepare the transaction again.",
        );
      }
    });
    stdout("Unsigned transaction prepared.");
    return 0;
  } catch (error) {
    stderr(
      error instanceof PrepareError || SAFE_HELPER_ERRORS.has(error?.message)
        ? error.message
        : "Could not prepare the unsigned transaction.",
    );
    return 1;
  } finally {
    try {
      await provider?.destroy?.();
    } catch {
      stderr("Could not close the RPC connection.");
    }
  }
}

if (import.meta.main) {
  process.exitCode = await runPrepare(process.argv.slice(2));
}
