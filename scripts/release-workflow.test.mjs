import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workflow = readFileSync(".github/workflows/release.yml", "utf8");
const steps =
  workflow
    .split("\n  release:\n")[1]
    ?.split("\n  browser:\n")[0]
    ?.split(/^      - /m) ?? [];

test("production pins main right after checkout, before setup or downloads", () => {
  assert.match(steps[1] ?? "", /actions\/checkout@/);
  const admission = steps[2] ?? "";
  assert.match(admission, /id: admission\n/);
  assert.match(
    admission,
    /if: inputs.environment == 'production' && !inputs.bootstrap && !inputs.rollback/,
  );
  assert.match(admission, /run: bash scripts\/admit-release.sh/);
  assert.ok(
    steps.some((step) =>
      step.includes("ADMITTED_SHA: ${{ steps.admission.outputs.sha }}"),
    ),
  );
});

test("other releases still check main immediately before authentication", () => {
  const auth = steps.findIndex((step) =>
    step.includes("google-github-actions/auth@"),
  );
  const guard = steps[auth - 1] ?? "";
  assert.match(
    guard,
    /if: inputs.environment != 'production' \|\| inputs.bootstrap \|\| inputs.rollback/,
  );
  assert.match(guard, /run: bash scripts\/admit-release.sh/);
});
