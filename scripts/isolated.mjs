// Use a fresh disposable store for each replay, without inheriting hosted credentials.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const mode = process.argv[2];
if (!["eval", "demo", "test"].includes(mode))
  throw Error("Choose eval, demo or test");
const {
  PATH,
  HOME,
  TEST_DATABASE_URL,
  TEST_MAPBOX_TOKEN,
  DISPLAY,
  XAUTHORITY,
  WAYLAND_DISPLAY,
  XDG_RUNTIME_DIR,
} = process.env;
const env = {
  PATH,
  HOME,
  DISPLAY,
  XAUTHORITY,
  WAYLAND_DISPLAY,
  XDG_RUNTIME_DIR,
  NEXT_TELEMETRY_DISABLED: "1",
};
const container = "aashray-replay-" + randomBytes(6).toString("hex");
function docker(...args) {
  return execFileSync("docker", args, { encoding: "utf8" }).trim();
}
function npm(...args) {
  execFileSync("npm", args, { stdio: "inherit", env });
}
let created = false;
try {
  let url = TEST_DATABASE_URL;
  if (!url) {
    const password = randomBytes(24).toString("hex");
    docker(
      "run",
      "--rm",
      "-d",
      "--name",
      container,
      "-p",
      "127.0.0.1::5432",
      "-e",
      "POSTGRES_PASSWORD=" + password,
      "-e",
      "POSTGRES_DB=aashray_test",
      "pgvector/pgvector:pg17",
    );
    created = true;
    docker(
      "exec",
      container,
      "sh",
      "-c",
      "apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq postgresql-17-postgis-3 >/dev/null",
    );
    const port = docker("port", container, "5432/tcp").split(":").at(-1);
    url =
      "postgresql://postgres:" +
      password +
      "@127.0.0.1:" +
      port +
      "/aashray_test";
  }
  if (!/^postgres(ql)?:\/\/[^/]*@127\.0\.0\.1:\d+\/aashray_test$/.test(url))
    throw Error("Requires disposable local aashray_test");
  Object.assign(env, {
    DATABASE_URL: url,
    DATABASE_URL_UNPOOLED: url,
    TEST_DATABASE_URL: url,
  });
  npm("run", "db:migrate");
  if (mode === "eval") npm("run", "eval:run");
  else {
    if (mode === "test") npm("test");
    if (TEST_MAPBOX_TOKEN) env.TEST_MAPBOX_TOKEN = TEST_MAPBOX_TOKEN;
    npm(
      "run",
      "test:e2e",
      "--",
      "tests/site.spec.ts",
      ...process.argv.slice(3),
    );
  }
} finally {
  if (created) docker("stop", container);
}
