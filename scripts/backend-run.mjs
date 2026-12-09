import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { debuglog, parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

const service = process.argv[2];

const commonKeys = ["DB_HOST", "DB_PORT", "DB_NAME", "JWT_SECRET"];

const serviceKeys = {
  issuer: [
    "ISSUER_DB_USER",
    "ISSUER_DB_PASSWORD",
    "ISSUER_PORT",
    "ISSUER_BROKER_SERVICE_TOKEN",
    "BROKER_ISSUER_SERVICE_TOKEN",
    "ISSUER_OUTBOX_RELAY_ENABLED",
    "ISSUER_OUTBOX_RELAY_POLL_DELAY",
    "ISSUER_OUTBOX_RELAY_INITIAL_BACKOFF",
    "ISSUER_OUTBOX_RELAY_MAX_BACKOFF",
    "ISSUER_OUTBOX_RELAY_BATCH_TIME_LIMIT",
    "ISSUER_OUTBOX_RELAY_LOCK_AT_MOST",
    "ISSUER_OUTBOX_RELAY_LOCK_MARGIN",
    "ISSUER_OUTBOX_RELAY_DB_TIMEOUT",
    "BROKER_API_URL",
    "ISSUER_BROKER_CONNECT_TIMEOUT",
    "ISSUER_BROKER_READ_TIMEOUT",
    "ISSUER_STORAGE_ENDPOINT",
    "ISSUER_STORAGE_REGION",
    "ISSUER_STORAGE_BUCKET",
    "ISSUER_STORAGE_ACCESS_KEY",
    "ISSUER_STORAGE_SECRET_KEY",
    "ISSUER_STORAGE_PATH_STYLE_ACCESS",
    "ISSUER_STORAGE_CONNECT_TIMEOUT",
    "ISSUER_STORAGE_API_CALL_ATTEMPT_TIMEOUT",
    "ISSUER_STORAGE_API_CALL_TIMEOUT",
  ],
  broker: [
    "BROKER_DB_USER",
    "BROKER_DB_PASSWORD",
    "BROKER_PORT",
    "BROKER_RISK_AI_ENABLED",
    "BROKER_RISK_AI_MODEL",
    "BROKER_RISK_AI_TIMEOUT",
    "OPENAI_API_KEY",
    "SPRING_PROFILES_ACTIVE",
    "BROKER_DEMO_ACCOUNT_ACTIVATION_ENABLED",
    "ISSUER_BROKER_SERVICE_TOKEN",
    "MTS_BROKER_SERVICE_TOKEN",
    "BROKER_ISSUER_SERVICE_TOKEN",
    "BROKER_OUTBOX_RELAY_ENABLED",
    "BROKER_ISSUER_CONNECT_TIMEOUT_MS",
    "BROKER_ISSUER_READ_TIMEOUT_MS",
    "BROKER_TRADING_SUPPORT_APPROVALS",
    "BROKER_WALLET_BINDING_OPERATOR_IDS",
    "ISSUER_API_URL",
    "MTS_API_URL",
    "BROKER_STORAGE_ENDPOINT",
    "BROKER_STORAGE_REGION",
    "BROKER_STORAGE_BUCKET",
    "BROKER_STORAGE_ACCESS_KEY",
    "BROKER_STORAGE_SECRET_KEY",
    "BROKER_STORAGE_PATH_STYLE_ACCESS",
    "BROKER_STORAGE_CONNECT_TIMEOUT",
    "BROKER_STORAGE_API_CALL_ATTEMPT_TIMEOUT",
    "BROKER_STORAGE_API_CALL_TIMEOUT",
    "BLOCKCHAIN_RPC_URL",
    "BLOCKCHAIN_CHAIN_ID",
    "BLOCKCHAIN_CONTRACT_ADDRESS",
    "BLOCKCHAIN_TREX_FACTORY_ADDRESS",
    "BLOCKCHAIN_OWNER_ADDRESS",
    "BLOCKCHAIN_OPERATOR_ADDRESS",
    "BLOCKCHAIN_OPERATOR_KEYSTORE_PATH",
    "BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD",
    "BLOCKCHAIN_DISPATCH_ENABLED",
    "BLOCKCHAIN_DISPATCH_POLL_DELAY",
    "BLOCKCHAIN_DISPATCH_LOCK_AT_MOST",
    "BLOCKCHAIN_REGISTRATION_POLL_INTERVAL_MS",
  ],
  mts: [
    "MTS_DB_USER",
    "MTS_DB_PASSWORD",
    "MTS_PORT",
    "MTS_PASSKEY_RP_ID",
    "MTS_PASSKEY_ORIGIN",
    "BROKER_API_URL",
    "MTS_BROKER_SERVICE_TOKEN",
  ],
};

if (!Object.hasOwn(serviceKeys, service)) {
  console.error("Usage: node scripts/backend-run.mjs <issuer|broker|mts>");
  process.exit(1);
}

if (debuglog("child_process").enabled) {
  console.error(
    "Disable Node child_process debugging before starting a backend.",
  );
  process.exit(1);
}

const root = fileURLToPath(new URL("../", import.meta.url));
const envFile = new URL("../.env", import.meta.url);
const fileEnv = parseEnv(readFileSync(envFile, "utf8"));

const systemKeys = new Set([
  "PATH",
  "SYSTEMROOT",
  "WINDIR",
  "COMSPEC",
  "PATHEXT",
  "TEMP",
  "TMP",
  "HOME",
  "USERPROFILE",
  "USERNAME",
  "USER",
  "HOMEDRIVE",
  "HOMEPATH",
  "APPDATA",
  "LOCALAPPDATA",
  "JAVA_HOME",
  "GRADLE_USER_HOME",
  "LANG",
  "LC_ALL",
]);

const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) =>
    systemKeys.has(key.toUpperCase()),
  ),
);

const accountKeystoreKeys =
  service === "broker"
    ? [
        ...new Set([...Object.keys(fileEnv), ...Object.keys(process.env)]),
      ].filter((key) =>
        /^BLOCKCHAIN_DEMO_ACCOUNT_[0-9A-F]{8}(?:_[0-9A-F]{4}){3}_[0-9A-F]{12}_KEYSTORE_(?:PATH|PASSWORD)$/.test(
          key,
        ),
      )
    : [];

for (const key of [
  ...commonKeys,
  ...serviceKeys[service],
  ...accountKeystoreKeys,
]) {
  const value = process.env[key] ?? fileEnv[key];

  if (value !== undefined) {
    env[key] = value;
  }
}

const passwordKey = `${service.toUpperCase()}_DB_PASSWORD`;

if (!env[passwordKey]) {
  console.error(`Missing required environment variable: ${passwordKey}`);
  process.exit(1);
}

console.log(`Starting ${service} backend...`);

const result = spawnSync(
  process.execPath,
  ["scripts/gradle.mjs", "--no-daemon", `:${service}:bootRun`],
  {
    cwd: root,
    env,
    stdio: "inherit",
  },
);

if (result.error) {
  console.error(result.error.message);
}

process.exit(result.status ?? 1);
