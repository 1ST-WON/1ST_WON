import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const fileEnv = parseEnv(
  readFileSync(new URL("../.env", import.meta.url), "utf8"),
);
const [command, ...rest] = process.argv.slice(2);

const args = Object.fromEntries(
  rest.map((arg) => {
    const match = /^([a-zA-Z_]+)=(.*)$/.exec(arg);
    if (!match) {
      console.error(`Use key=value arguments: ${arg}`);
      process.exit(1);
    }
    return [match[1], match[2]];
  }),
);

// 개발 DB와 섞이지 않도록 부하 실험은 항상 별도 Compose 프로젝트·볼륨·포트를 쓴다.
const project = process.env.LOAD_COMPOSE_PROJECT ?? "woncoin-load223";
const dbPort = process.env.LOAD_DB_PORT ?? "55223";
const composeEnv = { ...process.env, DB_PORT: dbPort };
const compose = [
  "compose",
  "--env-file",
  ".env",
  "-p",
  project,
  "-f",
  "infra/docker-compose.yml",
  "-f",
  "infra/docker-compose.load.yml",
];

function run(cmd, cmdArgs, env = composeEnv) {
  const result = spawnSync(cmd, cmdArgs, { cwd: root, env, stdio: "inherit" });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function psql(service, file, vars = {}) {
  const varArgs = Object.entries(vars).flatMap(([key, value]) => [
    "-v",
    `${key}=${value}`,
  ]);
  run("docker", [
    ...compose,
    "run",
    "--rm",
    service,
    "psql",
    "-X",
    "-v",
    "ON_ERROR_STOP=1",
    ...varArgs,
    "-f",
    file,
  ]);
}

function integer(name, value) {
  if (!/^[1-9][0-9]*$/.test(value)) {
    console.error(`${name} must be a positive integer: ${value}`);
    process.exit(1);
  }
  return value;
}

function backend(service) {
  const token =
    process.env.MTS_BROKER_SERVICE_TOKEN ?? fileEnv.MTS_BROKER_SERVICE_TOKEN;
  if (!token || token.length < 32) {
    console.error(
      "MTS_BROKER_SERVICE_TOKEN(32자 이상)이 .env에 없습니다. MTS와 Broker가 같은 값을 써야 청약 API가 동작합니다.",
    );
    process.exit(1);
  }
  run("node", ["scripts/backend-run.mjs", service], {
    ...process.env,
    DB_HOST: "127.0.0.1",
    DB_PORT: dbPort,
  });
}

function k6() {
  const scenario = args.scenario ?? "baseline";
  if (!["baseline", "ramp"].includes(scenario)) {
    console.error("scenario must be baseline or ramp");
    process.exit(1);
  }
  const resultDir = fileURLToPath(
    new URL("../infra/load/results/", import.meta.url),
  );
  mkdirSync(resultDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const env = {
    SCENARIO: scenario,
    BASE_URL: args.baseUrl ?? "http://host.docker.internal:8083",
    USERS: args.users,
    INCLUDE_PDF: args.pdf,
    THINK: args.think,
    QUANTITY: args.quantity,
    RAMP_STAGE: args.stage,
    RAMP_RATES: args.rates,
    MAX_VUS: args.maxVus,
  };
  const envArgs = Object.entries(env)
    .filter(([, value]) => value !== undefined)
    .flatMap(([key, value]) => ["-e", `${key}=${value}`]);
  run(
    "docker",
    [
      "run",
      "--rm",
      "--add-host=host.docker.internal:host-gateway",
      "-v",
      `${fileURLToPath(new URL("../infra/load/k6/", import.meta.url))}:/scripts:ro`,
      "-v",
      `${resultDir}:/results`,
      ...envArgs,
      "grafana/k6:1.7.1",
      "run",
      "--summary-export",
      `/results/${scenario}-${stamp}.json`,
      "/scripts/subscription.js",
    ],
    process.env,
  );
}

switch (command) {
  case "up":
    run("docker", [...compose, "up", "-d", "--wait", "postgres"]);
    run("docker", [...compose, "run", "--rm", "flyway", "migrate"]);
    psql("load-broker", "/seed/broker_users.sql");
    break;
  case "down":
    run("docker", [...compose, "down", "-v", "--remove-orphans"]);
    break;
  case "seed":
    psql("load-broker", "/load/load.sql", {
      users: integer("users", args.users ?? "1000"),
      cash: integer("cash", args.cash ?? "30000000"),
      hours: integer("hours", args.hours ?? "6"),
      ...(args.allow_existing === "1" ? { allow_existing: "1" } : {}),
    });
    break;
  case "open":
    psql("load-broker", "/load/open_offering.sql", {
      hours: integer("hours", args.hours ?? "6"),
    });
    break;
  case "verify":
    psql("load-broker", "/load/verify.sql");
    break;
  case "observe":
    psql("load-admin", "/load/observe.sql", {
      interval: integer("interval", args.interval ?? "2"),
      count: integer("count", args.count ?? "1"),
    });
    break;
  case "clean":
    psql("load-migration", "/load/clean.sql");
    break;
  case "be:broker":
    backend("broker");
    break;
  case "be:mts":
    backend("mts");
    break;
  case "k6":
    k6();
    break;
  default:
    console.error(
      "Usage: node scripts/load.mjs <up|down|seed|open|verify|observe|clean|be:broker|be:mts|k6> [key=value ...]",
    );
    process.exit(1);
}
