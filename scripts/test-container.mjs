// Test the production image against an isolated Postgres instance and HTTPS proxy.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { localDatabase } from "./local-db.mjs";
import { testResponses } from "./test-response.mjs";
import { freePort, worktreeId } from "./worktree.mjs";

/**
 * Start a retained `--no-db` container, run checks against it, stop it so
 * shutdown paths flush completely, inspect its final stderr and exit status,
 * and always remove the container afterwards (including on partial startup
 * failure).
 * @param {string} name
 * @param {() => Promise<void>} body
 * @param {{
 *   start: (name: string) => void;
 *   stop: (name: string) => void;
 *   readLogs: (name: string) => { status: number | null; stdout: string; stderr: string };
 *   inspectExitCode: (name: string) => { status: number | null; stdout: string; stderr: string };
 *   remove: (name: string) => { status: number | null; stderr: string };
 * }} ops
 */
export async function verifyNoDbContainerLifecycle(name, body, ops) {
  /** @type {unknown} */
  let failure;
  let hasFailure = false;
  let started = false;
  try {
    ops.start(name);
    started = true;
    await body();
  } catch (error) {
    failure = error;
    hasFailure = true;
  }
  try {
    if (started) ops.stop(name);
    if (!hasFailure) {
      const logs = ops.readLogs(name);
      assert.equal(
        logs.status,
        0,
        logs.stderr.trim() || `Failed to read logs for container ${name}`,
      );
      assert.ok(
        !logs.stderr.includes("auth_service_error"),
        "Unexpected database call during --no-db run",
      );
      const inspected = ops.inspectExitCode(name);
      assert.equal(
        inspected.status,
        0,
        inspected.stderr.trim() || `Failed to inspect container ${name}`,
      );
      const rawExitCode = inspected.stdout.trim();
      assert.equal(
        rawExitCode,
        "0",
        `Container ${name} exited with status ${rawExitCode || "(empty)"} during --no-db run`,
      );
    }
  } catch (error) {
    if (!hasFailure) {
      failure = error;
      hasFailure = true;
    } else {
      console.error(error instanceof Error ? error.message : String(error));
    }
  } finally {
    const removed = ops.remove(name);
    if (removed.status !== 0) {
      const message =
        removed.stderr.trim() || `Failed to remove container ${name}`;
      if (!hasFailure) {
        failure = new Error(message);
        hasFailure = true;
      } else if (!/No such container/i.test(message)) {
        console.error(message);
      }
    }
  }
  if (hasFailure) throw failure;
}

/** @param {string} name */
async function removeNetwork(name) {
  const deadline = Date.now() + 10_000;
  while (true) {
    const removed = spawnSync("docker", ["network", "rm", name], {
      encoding: "utf8",
    });
    if (removed.status === 0) return;
    if (Date.now() >= deadline) {
      console.error(
        removed.stderr.trim() || "Failed to remove Docker network " + name,
      );
      process.exitCode = 1;
      return;
    }
    await sleep(100);
  }
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const separator = rawArgs.indexOf("--");
  const scriptArgs = separator === -1 ? rawArgs : rawArgs.slice(0, separator);
  const playwrightArgs = separator === -1 ? [] : rawArgs.slice(separator + 1);
  let browser = false;
  let noDb = false;
  let suite = "all";
  for (const arg of scriptArgs) {
    if (arg === "--browser") browser = true;
    else if (arg === "--no-db") noDb = true;
    else if (
      arg === "--suite=all" ||
      arg === "--suite=smoke" ||
      arg === "--suite=browser"
    )
      suite = arg.slice("--suite=".length);
    else assert.fail("Unknown option: " + arg);
  }
  if (suite === "browser")
    assert.ok(browser, "--suite=browser requires --browser");
  if (noDb) {
    assert.equal(suite, "browser", "--no-db requires --suite=browser");
    assert.ok(
      process.env.CI,
      "--no-db requires CI=true so account and passkey specs are excluded from chrome",
    );
    const projects = playwrightArgs
      .filter((arg) => arg.startsWith("--project="))
      .map((arg) => arg.slice("--project=".length));
    const allowedNoDbProjects = new Set(["chrome", "firefox", "mobile-webkit"]);
    assert.ok(
      projects.length > 0 &&
        projects.every((project) => allowedNoDbProjects.has(project)),
      "--no-db requires explicit non-account --project= (chrome, firefox, or mobile-webkit)",
    );
    assert.ok(
      !playwrightArgs.includes("--project"),
      "Use --project=<name> with --no-db",
    );
  }

  const image =
    process.env.IMAGE ||
    "immune-routes:" + (worktreeId() || "local") + "-amd64";
  const platform = "linux/amd64";
  /** @param {...string} args */
  const run = (...args) => execFileSync("docker", args, { stdio: "inherit" });

  if (process.env.SKIP_BUILD !== "true")
    run("build", "--platform", platform, "-t", image, ".");

  const port = await freePort();
  const origin = "http://127.0.0.1:" + port;
  const db = noDb ? undefined : localDatabase({ test: true });
  const isolatedNetwork = noDb ? "ir-nodb-" + randomUUID() : undefined;
  if (isolatedNetwork) run("network", "create", isolatedNetwork);
  try {
    const network = db ? db.network : isolatedNetwork;
    assert.ok(network, "Expected an isolated Docker network");
    const provisioned = db
      ? db.up({ port, container: true })
      : {
          migration: undefined,
          app: {
            APP_ENV: "local",
            // Unreachable loopback port so any unexpected database query fails loudly.
            DATABASE_URL:
              "postgresql://immune_routes_app:unused@127.0.0.1:1/immune_routes",
            BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
            BETTER_AUTH_URL: `http://localhost:${port}`,
            GOOGLE_OAUTH_JSON: JSON.stringify({
              web: {
                client_id: "local-test.apps.googleusercontent.com",
                client_secret: randomBytes(32).toString("hex"),
              },
            }),
          },
        };
    const { app, migration } = provisioned;
    const args = [
      "run",
      ...(noDb ? [] : ["--rm"]),
      "--platform",
      platform,
      "--network",
      network,
      "--read-only",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges",
    ];
    /**
     * @param {NodeJS.ProcessEnv} config
     * @param {...string} other
     */
    const start = (config, ...other) =>
      execFileSync(
        "docker",
        [
          ...args,
          ...Object.keys(config).flatMap((key) => ["-e", key]),
          ...other,
        ],
        {
          stdio: "inherit",
          env: { ...process.env, ...config },
        },
      );
    if (suite !== "browser") {
      // The two different shutdown signals can arrive while a request drains.
      // Exercise the real image entry point with a counted pool shutdown.
      start(
        { APP_ENV: "local" },
        image,
        "--input-type=module",
        "--eval",
        `import assert from "node:assert/strict";
     import { entry } from "./build/server/index.js";
     let closes = 0;
     entry.module.httpRuntime.closeServices = async () => { closes++; };
     await import("./server.mjs");
     setImmediate(() => {
       process.emit("SIGTERM");
       process.emit("SIGINT");
     });
     process.once("beforeExit", () => assert.equal(closes, 1));`,
      );
      // Both failure paths must write only the fixed incident and exit promptly.
      for (const failure of [
        'setImmediate(() => { throw new Error("private diagnostic") });',
        'Promise.reject(new Error("private diagnostic"));',
      ]) {
        const crash = spawnSync(
          "docker",
          [
            ...args,
            "-e",
            "APP_ENV=local",
            image,
            "--input-type=module",
            "--eval",
            'await import("./server.mjs");' + failure,
          ],
          { encoding: "utf8", timeout: 30000 },
        );
        assert.equal(crash.status, 1);
        assert.deepEqual(JSON.parse(crash.stderr), {
          severity: "ERROR",
          "@type":
            "type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent",
          event: "atlas_error",
          message: "Fatal server error",
          operation: "http",
        });
      }
    }
    // Exercise the migration files baked into the release image.
    if (migration) start(migration, image, "./scripts/migrate.ts", "local");
    // Check both hosted origins with the exact same image. Never pass hosted
    // credentials to tests. Exercise real database and browser flows locally.
    const environments =
      suite === "browser"
        ? [["local", "", "true"]]
        : [
            ["staging", "staging.immuneroutes.org"],
            ["production", "www.immuneroutes.org"],
            ["local", "", "false"],
            ["local", "", "true"],
          ];
    for (const [environment, host, commentary] of environments) {
      // Docker may still be removing the previous --rm container after stop.
      const name = "immune-routes-test-" + randomUUID();
      const startContainer = () =>
        start(
          host
            ? {
                APP_ENV: environment,
                BETTER_AUTH_URL: "https://" + host,
                PUBLIC_OPERATOR_DETAILS: "Example Operator",
                PUBLIC_CONTACT_EMAIL: "support@example.org",
                RELEASE_SHA: "a".repeat(40),
                GOOGLE_CLOUD_PROJECT: "atlas-example",
              }
            : {
                ...app,
                COMMENTARY_ENABLED: commentary,
                POSTHOG_PROJECT_TOKEN:
                  commentary === "true" ? "phc_" + "a".repeat(40) : "",
              },
          "--pull=never",
          "-d",
          "--name",
          name,
          "-e",
          "PORT=8765",
          "-p",
          "127.0.0.1:" + port + ":8765",
          image,
        );
      async function runContainerChecks() {
        if (noDb) {
          const deadline = Date.now() + 30_000;
          while (true) {
            try {
              const health = await fetch(origin + "/health", {
                signal: AbortSignal.timeout(5000),
                redirect: "error",
              });
              assert.equal(health.status, 200);
              assert.equal((await health.json()).status, "ok");
              break;
            } catch (error) {
              if (Date.now() >= deadline) throw error;
              await sleep(100);
            }
          }
          const account = await fetch(origin + "/api/account", {
            headers: { "Sec-Fetch-Site": "same-origin" },
            signal: AbortSignal.timeout(5000),
            redirect: "error",
          });
          assert.equal(account.status, 200);
          assert.deepEqual(await account.json(), {
            user: null,
            place: null,
            google: true,
            passwordLogin: true,
            emailService: false,
            passkeys: true,
          });
        } else {
          execFileSync(process.execPath, ["scripts/smoke.mjs", origin, host], {
            stdio: "inherit",
          });
        }
        if (suite !== "browser")
          await testResponses(origin, host, name, commentary === "true");
        const runPlaywright =
          !host &&
          browser &&
          (suite !== "smoke" ||
            commentary === "false" ||
            playwrightArgs.length > 0);
        if (runPlaywright) {
          const extra =
            commentary === "true" && playwrightArgs.length > 0
              ? playwrightArgs
              : [];
          execFileSync(
            "pnpm",
            ["--filter", "web", "exec", "playwright", "test", ...extra],
            {
              stdio: "inherit",
              env: {
                ...process.env,
                COMMENTARY_ENABLED: commentary,
                CONTAINER_PORT: String(port),
                TEST_DATABASE: "1",
              },
            },
          );
        }
      }
      if (noDb) {
        await verifyNoDbContainerLifecycle(name, runContainerChecks, {
          start: () => startContainer(),
          stop: (container) => run("stop", container),
          readLogs: (container) =>
            spawnSync("docker", ["logs", container], { encoding: "utf8" }),
          inspectExitCode: (container) =>
            spawnSync(
              "docker",
              ["inspect", "--format", "{{.State.ExitCode}}", container],
              { encoding: "utf8" },
            ),
          remove: (container) =>
            spawnSync("docker", ["rm", "-f", container], { encoding: "utf8" }),
        });
      } else {
        startContainer();
        try {
          await runContainerChecks();
        } finally {
          run("stop", name);
        }
      }
    }
  } finally {
    db?.cleanup();
    if (isolatedNetwork) await removeNetwork(isolatedNetwork);
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
