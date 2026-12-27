import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

import { aligned } from "./dependabot-policy.mjs";

await test("CI, Docker and developer tool versions agree", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const dockerfile = readFileSync("Dockerfile", "utf8");
  assert.ok(
    aligned(dockerfile, pkg),
    "Run pnpm run sync:pnpm after updating the pnpm image",
  );
  const node = execFileSync("bash", ["scripts/node-version.sh"], {
    encoding: "utf8",
  }).trim();
  assert.equal(pkg.engines.node, "^" + node, "Align Node with the builder");
  const image = readFileSync(".github/compose.yaml", "utf8").match(
    /^ +image: hashicorp\/terraform:(\d+\.\d+\.\d+)@sha256:[a-f0-9]{64}$/m,
  );
  assert.equal(
    image?.[1],
    readFileSync(".terraform-version", "utf8").trim(),
    "Align Terraform with the CI image",
  );
});

/** @param {Record<string, Record<string, string> | undefined>} manifest */
function ranges(manifest) {
  // A peer range states compatibility. It is not a version choice.
  return ["dependencies", "devDependencies", "optionalDependencies"]
    .flatMap((field) => Object.entries(manifest[field] ?? {}))
    .filter(
      ([, version]) =>
        !/^(?:workspace:|catalog:|\d+\.\d+\.\d+(?:-[\w.-]+)?$)/.test(version),
    )
    .map((entry) => entry.join("@"));
}

await test("every workspace package pins exact dependency versions", () => {
  assert.deepEqual(
    ranges({
      dependencies: { a: "1.2.3", b: "1.0.0-rc.4", c: "~1.2.3", d: "1.2" },
      devDependencies: { e: "workspace:*", f: "catalog:", g: "^1.2.3" },
      optionalDependencies: { h: "latest", i: "1.2.3 || 2.0.0" },
      peerDependencies: { j: "^1.2.3" },
    }),
    ["c@~1.2.3", "d@1.2", "g@^1.2.3", "h@latest", "i@1.2.3 || 2.0.0"],
  );
  const manifests = execFileSync(
    "git",
    [
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "package.json",
      "*/package.json",
    ],
    {
      encoding: "utf8",
    },
  )
    .trim()
    .split("\n");
  assert.ok(manifests.includes("apps/web/package.json"));
  for (const file of manifests)
    assert.deepEqual(ranges(JSON.parse(readFileSync(file, "utf8"))), [], file);
});
