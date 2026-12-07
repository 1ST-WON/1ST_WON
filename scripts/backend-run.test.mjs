import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const services = ["issuer", "broker", "mts"];
const operator = {
  BLOCKCHAIN_OPERATOR_KEYSTORE_PATH: "fake-operator-keystore.json",
  BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD: "fake-operator-password",
};
const dispatch = {
  BLOCKCHAIN_DISPATCH_ENABLED: "true",
  BLOCKCHAIN_DISPATCH_POLL_DELAY: "2s",
  BLOCKCHAIN_DISPATCH_LOCK_AT_MOST: "PT30S",
};
const ownerSecrets = {
  BLOCKCHAIN_OWNER_PRIVATE_KEY: "fake-owner-private-key",
  BLOCKCHAIN_OWNER_KEYSTORE_PATH: "fake-owner-keystore.json",
  BLOCKCHAIN_OWNER_KEYSTORE_PASSWORD: "fake-owner-password",
};
const demoKeystores = {
  BLOCKCHAIN_DEMO_ACCOUNT_AAAAAAAA_BBBB_CCCC_DDDD_EEEEEEEEEEEE_KEYSTORE_PATH:
    "fake-demo-keystore.json",
  BLOCKCHAIN_DEMO_ACCOUNT_AAAAAAAA_BBBB_CCCC_DDDD_EEEEEEEEEEEE_KEYSTORE_PASSWORD:
    "fake-demo-password",
};
const database = {
  ISSUER_DB_PASSWORD: "fake-issuer-db-password",
  BROKER_DB_PASSWORD: "fake-broker-db-password",
  MTS_DB_PASSWORD: "fake-mts-db-password",
};
const systemEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) =>
    ["SYSTEMROOT", "WINDIR"].includes(key.toUpperCase()),
  ),
);
const childMarker = "Mock bootRun verified";
const fakeDebugRpcKey = "fake-debug-rpc-key";

function absent(variables) {
  return Object.fromEntries(Object.keys(variables).map((key) => [key, null]));
}

function fixture(
  t,
  { service = "broker", fileEnv = {}, processEnv = {}, expected = {} } = {},
) {
  const temp = mkdtempDisposableSync(join(tmpdir(), "won-backend-run-"));
  t.after(() => temp.remove());
  const scripts = join(temp.path, "scripts");
  mkdirSync(scripts);
  copyFileSync(
    new URL("./backend-run.mjs", import.meta.url),
    join(scripts, "backend-run.mjs"),
  );
  if (fileEnv !== null) {
    writeFileSync(
      join(temp.path, ".env"),
      Object.entries({ ...database, ...fileEnv })
        .map(([key, value]) => `${key}=${value}`)
        .join("\n"),
    );
  }
  writeFileSync(
    join(scripts, "gradle.mjs"),
    `import assert from "node:assert/strict";
assert.deepEqual(process.argv.slice(2), ${JSON.stringify(["--no-daemon", `:${service}:bootRun`])});
for (const [key, value] of Object.entries(${JSON.stringify(expected)})) {
  assert.ok((process.env[key] ?? null) === value, key);
}
console.log(${JSON.stringify(childMarker)});
`,
  );
  return () =>
    spawnSync(process.execPath, [join(scripts, "backend-run.mjs"), service], {
      cwd: temp.path,
      encoding: "utf8",
      env: { ...systemEnv, ...processEnv },
      timeout: 10_000,
    });
}

function assertStarted(result, service = "broker") {
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split(/\r?\n/), [
    `Starting ${service} backend...`,
    childMarker,
  ]);
  assert.equal(result.stderr, "");
}

test("1. Broker receives the Operator keystore path from .env", (t) => {
  const path = {
    BLOCKCHAIN_OPERATOR_KEYSTORE_PATH:
      operator.BLOCKCHAIN_OPERATOR_KEYSTORE_PATH,
  };
  assertStarted(fixture(t, { fileEnv: path, expected: path })());
});

test("2. Broker receives the Operator keystore password from the process", (t) => {
  const password = {
    BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD:
      operator.BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD,
  };
  assertStarted(fixture(t, { processEnv: password, expected: password })());
});

test("3. Broker receives the Dispatch enable flag", (t) => {
  const enabled = {
    BLOCKCHAIN_DISPATCH_ENABLED: dispatch.BLOCKCHAIN_DISPATCH_ENABLED,
  };
  assertStarted(fixture(t, { fileEnv: enabled, expected: enabled })());
});

test("4. Broker receives the Dispatch poll delay and lock duration", (t) => {
  const timing = {
    BLOCKCHAIN_DISPATCH_POLL_DELAY: dispatch.BLOCKCHAIN_DISPATCH_POLL_DELAY,
    BLOCKCHAIN_DISPATCH_LOCK_AT_MOST: dispatch.BLOCKCHAIN_DISPATCH_LOCK_AT_MOST,
  };
  assertStarted(fixture(t, { fileEnv: timing, expected: timing })());
});

test("5. Missing Dispatch settings are left to the application defaults", (t) => {
  assertStarted(fixture(t, { expected: absent(dispatch) })());
  const configuration = readFileSync(
    new URL(
      "../backend/broker/src/main/resources/application.yml",
      import.meta.url,
    ),
    "utf8",
  );
  assert.ok(
    /^\s*enabled: \$\{BLOCKCHAIN_DISPATCH_ENABLED:false\}\s*$/m.test(
      configuration,
    ),
    "Broker Dispatch must default to disabled",
  );
});

for (const [index, service] of ["issuer", "mts"].entries()) {
  test(`${index + 6}. ${service} receives neither Operator keystore nor Dispatch settings`, (t) => {
    const brokerOnly = { ...operator, ...dispatch };
    const run = fixture(t, {
      service,
      fileEnv: brokerOnly,
      processEnv: brokerOnly,
      expected: absent(brokerOnly),
    });
    assertStarted(run(), service);
  });
}

test("8. No service receives Owner signing secrets", (t) => {
  const ownerAddress = {
    BLOCKCHAIN_OWNER_ADDRESS: "fake-public-owner-address",
  };
  for (const service of services) {
    const run = fixture(t, {
      service,
      fileEnv: { ...ownerSecrets, ...ownerAddress },
      processEnv: ownerSecrets,
      expected: {
        ...absent(ownerSecrets),
        ...(service === "broker" ? ownerAddress : absent(ownerAddress)),
      },
    });
    assertStarted(run(), service);
  }
});

test("9. The process environment takes precedence over .env", (t) => {
  const overrides = {
    BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD: "fake-override-password",
    BLOCKCHAIN_DISPATCH_POLL_DELAY: "4s",
  };
  const fileEnv = { ...operator, ...dispatch };
  assertStarted(
    fixture(t, {
      fileEnv,
      processEnv: overrides,
      expected: { ...fileEnv, ...overrides },
    })(),
  );
});

test("10. Repeated runs forward the same settings", (t) => {
  const settings = { ...operator, ...dispatch };
  const run = fixture(t, { fileEnv: settings, expected: settings });
  assertStarted(run());
  assertStarted(run());
});

test("11. Launcher output omits fake RPC and password values", (t) => {
  const rpcKey = "fake-rpc-auth-token";
  const inputs = {
    ...operator,
    BLOCKCHAIN_RPC_URL: `https://rpc.example.invalid/${rpcKey}`,
  };
  const result = fixture(t, { fileEnv: inputs, expected: inputs })();
  for (const secret of [
    rpcKey,
    operator.BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD,
    database.BROKER_DB_PASSWORD,
  ]) {
    assert.equal(result.stdout.includes(secret), false);
    assert.equal(result.stderr.includes(secret), false);
  }
  assertStarted(result);
});

test("12. Existing demo account keystores are accepted only for Broker", (t) => {
  const extraDemoKeystore = {
    BLOCKCHAIN_DEMO_ACCOUNT_11111111_2222_3333_4444_555555555555_KEYSTORE_PATH:
      "fake-demo-process-keystore.json",
  };
  const invalidDemoKeystore = {
    BLOCKCHAIN_DEMO_ACCOUNT_NOT_A_UUID_KEYSTORE_PASSWORD:
      "fake-invalid-password",
  };
  const validKeystores = { ...demoKeystores, ...extraDemoKeystore };
  for (const service of services) {
    const run = fixture(t, {
      service,
      fileEnv: { ...demoKeystores, ...invalidDemoKeystore },
      processEnv: extraDemoKeystore,
      expected: {
        ...(service === "broker" ? validKeystores : absent(validKeystores)),
        ...absent(invalidDemoKeystore),
      },
    });
    assertStarted(run(), service);
  }
});

test("13. An unsupported service is rejected before launching bootRun", (t) => {
  const result = fixture(t, { service: "toString" })();
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr.trim(),
    "Usage: node scripts/backend-run.mjs <issuer|broker|mts>",
  );
});

test("Unrelated Node debugging preserves Broker environment forwarding", (t) => {
  const run = fixture(t, {
    fileEnv: operator,
    processEnv: { NODE_DEBUG: "HTTP*" },
    expected: operator,
  });
  assertStarted(run());
});

for (const setting of [
  "child_process",
  "CHILD_PROCESS",
  "http,ChIlD_pRoCeSs",
  "child_*",
  "*",
  "*,-child_process",
]) {
  test(`Blocks unsafe Node debugging (${setting}) before launching a backend`, (t) => {
    assertDebugBlocked(
      fixture(t, {
        fileEnv: {
          ...operator,
          BLOCKCHAIN_RPC_URL: `https://rpc.example.invalid/${fakeDebugRpcKey}`,
        },
        processEnv: { NODE_DEBUG: setting, ...operator },
      })(),
    );
  });
}

test("Blocks unsafe Node debugging before reading .env", (t) => {
  assertDebugBlocked(
    fixture(t, {
      fileEnv: null,
      processEnv: { NODE_DEBUG: "child_process" },
    })(),
  );
});

function assertDebugBlocked(result) {
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.ok(
    result.stdout === "",
    "Blocked launcher must not start the backend",
  );
  assert.ok(
    result.stderr
      .trimEnd()
      .endsWith(
        "Disable Node child_process debugging before starting a backend.",
      ),
    "Blocked launcher must emit the fixed diagnostic",
  );
  assert.ok(
    !/^CHILD_PROCESS \d+:/m.test(result.stderr),
    "Launcher must not spawn a child",
  );
  for (const secret of [
    fakeDebugRpcKey,
    operator.BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD,
  ]) {
    assert.ok(
      !result.stderr.includes(secret),
      "Blocked launcher must not expose fixture secrets",
    );
  }
}
