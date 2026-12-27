import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * @typedef {{
 *   title?: string;
 *   file?: string;
 *   suites?: PlaywrightSuite[];
 *   specs?: Array<{
 *     title: string;
 *     file: string;
 *     line: number;
 *     column: number;
 *     tests: Array<{ projectName: string }>;
 *   }>;
 * }} PlaywrightSuite
 */

/**
 * @param {PlaywrightSuite[]} suites
 * @param {string[]} prefix
 * @returns {string[]}
 */
function collectTests(suites, prefix = []) {
  /** @type {string[]} */
  const ids = [];
  for (const suite of suites) {
    const next = suite.title ? [...prefix, suite.title] : prefix;
    for (const spec of suite.specs ?? []) {
      for (const item of spec.tests) {
        ids.push(
          `${item.projectName} :: ${spec.file}:${spec.line}:${spec.column} :: ${[...next, spec.title].join(" > ")}`,
        );
      }
    }
    if (suite.suites) ids.push(...collectTests(suite.suites, next));
  }
  return ids;
}

/** @param {string[]} extraArgs */
async function listPlaywrightTests(extraArgs = []) {
  const cli = resolve("apps/web/node_modules/@playwright/test/cli.js");
  const { stdout } = await execFileAsync(
    process.execPath,
    [cli, "test", "--list", "--reporter=json", ...extraArgs],
    {
      cwd: resolve("apps/web"),
      env: {
        ...process.env,
        CI: "true",
        TEST_DATABASE: "1",
        COMMENTARY_ENABLED: "true",
      },
      maxBuffer: 10 * 1024 * 1024,
    },
  );
  /** @type {{ suites?: PlaywrightSuite[] }} */
  const report = JSON.parse(stdout);
  return collectTests(report.suites ?? []);
}

await test("CI browser matrix covers every Playwright CI project and exact test identity", async () => {
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  const matrixBlock = workflow.match(
    /^ {2}browser:[\s\S]*?matrix:\n\s+include:\n([\s\S]*?)\n {4}env:/m,
  )?.[1];
  assert.ok(matrixBlock, "Missing browser matrix include block in ci.yml");

  const entries = [
    ...matrixBlock.matchAll(
      /- name: (\S+)\n\s+suite: (\S+)\n\s+needs_db: (true|false)\n\s+install: '?(.*?)'?\n\s+project: (\S+)\n\s+shard: '?(.*?)'?(?=\n|$)/g,
    ),
  ].map((m) => ({
    name: m[1] ?? "",
    suite: m[2] ?? "",
    needsDb: m[3] === "true",
    install: m[4] ?? "",
    project: m[5] ?? "",
    shard: m[6] ?? "",
  }));

  assert.equal(entries.length, 13, "Expected 13 CI browser shards");
  assert.equal(
    new Set(entries.map((entry) => entry.name)).size,
    entries.length,
    "CI browser matrix shard names must be unique",
  );
  assert.ok(
    entries.some((e) => e.suite === "smoke"),
    "CI browser matrix must include a smoke suite entry",
  );
  for (const entry of entries) {
    const expectedNeedsDb =
      entry.suite === "smoke" || entry.project === "chrome-accounts";
    assert.equal(
      entry.needsDb,
      expectedNeedsDb,
      `${entry.name} has unexpected needs_db=${entry.needsDb}`,
    );
    const expectedInstall =
      entry.project === "firefox"
        ? "firefox"
        : entry.project === "mobile-webkit"
          ? "webkit"
          : "";
    assert.equal(
      entry.install,
      expectedInstall,
      `${entry.name} has unexpected install=${entry.install}`,
    );
  }

  // Evaluate apps/web/playwright.config.ts under CI=true, TEST_DATABASE=1, COMMENTARY_ENABLED=true.
  const prevCI = process.env.CI;
  const prevDb = process.env.TEST_DATABASE;
  const prevComm = process.env.COMMENTARY_ENABLED;
  process.env.CI = "true";
  process.env.TEST_DATABASE = "1";
  process.env.COMMENTARY_ENABLED = "true";
  /** @type {{ projects?: Array<{ name?: string }> }} */
  let config;
  try {
    config = (
      await import(
        new URL("../apps/web/playwright.config.ts?ci-matrix", import.meta.url)
          .href
      )
    ).default;
  } finally {
    if (prevCI === undefined) delete process.env.CI;
    else process.env.CI = prevCI;
    if (prevDb === undefined) delete process.env.TEST_DATABASE;
    else process.env.TEST_DATABASE = prevDb;
    if (prevComm === undefined) delete process.env.COMMENTARY_ENABLED;
    else process.env.COMMENTARY_ENABLED = prevComm;
  }

  const configured = (config.projects ?? [])
    .map((p) => p.name)
    .filter((name) => typeof name === "string")
    .sort();
  assert.ok(
    configured.length > 0,
    "Expected configured CI Playwright projects",
  );

  /** @type {Map<string, string[]>} */
  const byProject = new Map();
  for (const entry of entries) {
    const list = byProject.get(entry.project) ?? [];
    list.push(entry.shard);
    byProject.set(entry.project, list);
  }
  assert.deepEqual(
    [...byProject.keys()].sort(),
    configured,
    "CI browser matrix projects must match apps/web/playwright.config.ts",
  );

  for (const [project, shards] of byProject) {
    if (shards.length === 1 && shards[0] === "") continue;
    const total = shards.length;
    const parsed = shards.map((value) => {
      const match = /^(\d+)\/(\d+)$/.exec(value);
      assert.ok(match, `Invalid shard specification ${value} for ${project}`);
      assert.equal(
        Number(match[2]),
        total,
        `Shard total mismatch for ${project}: ${value}`,
      );
      return Number(match[1]);
    });
    assert.deepEqual(
      parsed.sort((a, b) => a - b),
      Array.from({ length: total }, (_, i) => i + 1),
      `Project ${project} shards must cover 1/${total}..${total}/${total} without gaps`,
    );
  }

  // Verify the required aggregate gate cannot be skipped on upstream failure
  // and requires positive completion receipts for every exact matrix shard.
  const gateBlock = workflow.match(/^ {2}container:\n([\s\S]*)$/m)?.[1] ?? "";
  assert.match(gateBlock, /name: Image and desktop Chrome/);
  assert.match(gateBlock, /if: \$\{\{ always\(\) \}\}/);
  assert.match(gateBlock, /\[\[ "\$IMAGE_RESULT" == success \]\]/);
  assert.match(gateBlock, /\[\[ "\$BROWSER_RESULT" == success \]\]/);
  const expectedMatch = gateBlock.match(/expected=\(([^)]+)\)/);
  assert.ok(expectedMatch?.[1], "Missing expected shard receipt list in gate");
  assert.deepEqual(
    expectedMatch[1]
      .trim()
      .split(/\s+/)
      .sort((a, b) => a.localeCompare(b)),
    entries.map((entry) => entry.name).sort((a, b) => a.localeCompare(b)),
    "Container gate expected shard receipts must match browser matrix names",
  );

  // Compare exact Playwright test identities across all shards against unsharded CI.
  // Warm Playwright's transform cache once before fanning out shard listings so
  // concurrent processes never race on source-map writes.
  const unsharded = await listPlaywrightTests();
  const perShard = await Promise.all(
    entries.map((entry) =>
      listPlaywrightTests([
        `--project=${entry.project}`,
        ...(entry.shard ? [`--shard=${entry.shard}`] : []),
      ]),
    ),
  );
  /** @type {Map<string, string>} */
  const seen = new Map();
  for (const [index, tests] of perShard.entries()) {
    const entry = entries[index];
    assert.ok(entry);
    assert.ok(tests.length > 0, `Shard ${entry.name} selected zero tests`);
    for (const id of tests) {
      if (!entry.needsDb) {
        assert.ok(
          !/\b(account|passkey)\.spec\.ts\b/.test(id),
          `No-DB shard ${entry.name} unexpectedly selected ${id}`,
        );
      }
      assert.equal(
        seen.has(id),
        false,
        `Duplicate test ${id} in ${entry.name} (already in ${seen.get(id)})`,
      );
      seen.set(id, entry.name);
    }
  }
  assert.deepEqual(
    [...seen.keys()].sort(),
    [...unsharded].sort(),
    "Union of CI shards must exactly match the unsharded CI Playwright test set",
  );
});
