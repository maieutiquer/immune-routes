import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

await test("CI browser matrix covers every Playwright CI project and fails closed", async () => {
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
  assert.ok(entries.length > 0, "Expected at least one browser matrix entry");
  assert.ok(
    entries.some((e) => e.suite === "smoke"),
    "CI browser matrix must include a smoke suite entry",
  );
  for (const entry of entries) {
    if (entry.suite === "smoke" || entry.project === "chrome-accounts") {
      assert.equal(
        entry.needsDb,
        true,
        `${entry.name} must run against disposable Postgres`,
      );
    }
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
    "Gate expected shards must match the browser matrix names",
  );
});
