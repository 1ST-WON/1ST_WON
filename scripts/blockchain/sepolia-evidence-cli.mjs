import { randomUUID } from "node:crypto";
import { link, open, readFile, rename, unlink } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const OPTIONS = {
  collect: ["input", "journal"],
  status: ["journal"],
  finalize: ["input", "journal", "output"],
  "broker-request": ["manifest", "security-key", "output"],
};

class CliError extends Error {}
const USAGE =
  "Usage: pnpm ct:evidence <collect|status|finalize|broker-request> with the options in contracts/README.md";

function argumentsFor(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      tokens: true,
      options: Object.fromEntries(
        ["input", "journal", "output", "manifest", "security-key"].map(
          (key) => [key, { type: "string" }],
        ),
      ),
    });
  } catch {
    throw new CliError(USAGE);
  }
  const { values, positionals, tokens } = parsed;
  const [command] = positionals;
  const fields = Object.hasOwn(OPTIONS, command) ? OPTIONS[command] : [];
  if (
    positionals.length !== 1 ||
    fields.length === 0 ||
    tokens.filter((token) => token.kind === "option").length !==
      fields.length ||
    tokens.some((token) => token.kind === "option-terminator") ||
    Object.keys(values).length !== fields.length ||
    !fields.every((field) => values[field]?.trim())
  ) {
    throw new CliError(USAGE);
  }
  const paths = fields.filter((key) => key !== "security-key");
  const normalized = Object.fromEntries(
    paths.map((key) => [key, resolve(values[key])]),
  );
  const comparablePaths = Object.values(normalized).map((value) =>
    process.platform === "win32" ? value.toLowerCase() : value,
  );
  if (new Set(comparablePaths).size !== comparablePaths.length) {
    throw new CliError("Use separate paths for evidence input and output.");
  }
  return { ...normalized, command, securityKey: values["security-key"] };
}

async function readJson(path, fallback) {
  let source;
  try {
    source = (await readFile(path, "utf8")).replace(/^\uFEFF/, "");
  } catch (error) {
    if (error.code === "ENOENT" && fallback) return fallback();
    throw new CliError("Could not read an evidence file.");
  }
  let document;
  try {
    document = JSON.parse(source);
  } catch {
    throw new CliError("Evidence files must contain valid JSON.");
  }
  const stack = [];
  let previous;
  for (const [token] of source.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\]:,]/g)) {
    if (token === "{") stack.push(new Set());
    else if (token === "[") stack.push(null);
    else if (token === "}" || token === "]") stack.pop();
    else if (token === ":") {
      const fields = stack.at(-1);
      const key = JSON.parse(previous);
      if (fields.has(key))
        throw new CliError("Evidence JSON contains a duplicate key.");
      fields.add(key);
    }
    previous = token;
  }
  return document;
}

async function withFileLock(path, action) {
  const lockPath = path + ".lock";
  let lock;
  try {
    lock = await open(lockPath, "wx", 0o600);
  } catch (error) {
    if (error.code === "EEXIST")
      throw new CliError("Evidence file is locked by another operation.");
    throw new CliError("Could not lock the evidence file.");
  }
  try {
    await lock.writeFile(
      JSON.stringify({
        pid: process.pid,
        startedAt: new Date().toISOString(),
      }) + "\n",
    );
    return await action();
  } finally {
    try {
      await lock.close();
    } finally {
      await unlink(lockPath);
    }
  }
}

async function save(path, document, replace) {
  const temporary = join(
    dirname(path),
    "." + basename(path) + "." + randomUUID() + ".tmp",
  );
  let created = false;
  let moved = false;
  try {
    const file = await open(temporary, "wx", 0o600);
    created = true;
    try {
      await file.writeFile(JSON.stringify(document, null, 2) + "\n");
      await file.sync();
    } finally {
      await file.close();
    }
    if (replace) {
      await rename(temporary, path);
      moved = true;
    } else {
      await link(temporary, path);
    }
  } catch (error) {
    if (error.code === "EEXIST")
      throw new CliError("Evidence output already exists.");
    throw new CliError("Could not atomically save the evidence output.");
  } finally {
    if (created && !moved) await unlink(temporary);
  }
}

function rpcEndpoint(env) {
  const url = URL.parse(env.BLOCKCHAIN_RPC_URL ?? "");
  if (url?.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new CliError(
      "Set BLOCKCHAIN_RPC_URL to an HTTPS endpoint in the execution shell.",
    );
  }
  return url.href;
}

function readOnlyProvider(provider) {
  return {
    getNetwork: () => provider.getNetwork(),
    getBlock: (tag) => provider.getBlock(tag),
    getTransaction: (hash) => provider.getTransaction(hash),
    getTransactionReceipt: (hash) => provider.getTransactionReceipt(hash),
    getCode: (address, tag) => provider.getCode(address, tag),
    call: (request) => provider.call(request),
    getLogs: (request) => provider.getLogs(request),
  };
}

export async function runEvidence(
  argv,
  {
    env = process.env,
    createProvider,
    stdout = console.log,
    stderr = console.error,
  } = {},
) {
  let provider;
  let EvidenceError;
  try {
    if (
      [env.NODE_DEBUG, env.NODE_DEBUG_NATIVE, env.NODE_OPTIONS].some((value) =>
        value?.trim(),
      ) ||
      process.execArgv.some((arg) =>
        /^--inspect(?:-(?:brk|wait))?(?:=|$)/.test(arg),
      )
    ) {
      throw new CliError(
        "Disable Node diagnostics before processing deployment evidence.",
      );
    }
    const options = argumentsFor(argv);
    const evidence = await import("./sepolia-evidence.mjs");
    EvidenceError = evidence.EvidenceError;
    if (options.command === "status") {
      const journal = await readJson(options.journal, evidence.emptyJournal);
      stdout(JSON.stringify(evidence.journalStatus(journal), null, 2));
    } else if (options.command === "broker-request") {
      const manifest = await readJson(options.manifest);
      const body = evidence.buildBrokerRegistrationRequest(
        manifest,
        options.securityKey,
      );
      await save(options.output, body, false);
      stdout("Broker registration request prepared.");
    } else {
      const input = await readJson(options.input);
      const endpoint = rpcEndpoint(env);
      if (createProvider) {
        provider = createProvider(endpoint);
      } else {
        const { JsonRpcProvider } = await import("ethers");
        provider = new JsonRpcProvider(endpoint, undefined, {
          cacheTimeout: -1,
        });
      }
      const chain = readOnlyProvider(provider);
      if (options.command === "collect") {
        await withFileLock(options.journal, async () => {
          const journal = await readJson(
            options.journal,
            evidence.emptyJournal,
          );
          const next = await evidence.collectEvidence(chain, input, journal);
          if (next !== journal) await save(options.journal, next, true);
          stdout(
            next === journal
              ? "already-recorded"
              : "Finalized operation recorded.",
          );
        });
      } else {
        await withFileLock(options.output, async () => {
          const journal = await readJson(options.journal);
          const manifest = await readJson(
            options.output,
            evidence.emptyManifest,
          );
          const next = await evidence.finalizeManifest(
            chain,
            input,
            journal,
            manifest,
          );
          if (next !== manifest) await save(options.output, next, true);
          stdout(
            next === manifest
              ? "already-finalized"
              : "Deployment manifest finalized.",
          );
        });
      }
    }
    return 0;
  } catch (error) {
    stderr(
      error instanceof CliError ||
        (EvidenceError && error instanceof EvidenceError)
        ? error.message
        : "Could not verify or save deployment evidence.",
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

if (import.meta.main)
  process.exitCode = await runEvidence(process.argv.slice(2));
