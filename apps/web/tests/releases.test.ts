import assert from "node:assert/strict";
import test from "node:test";

import { entries, studies } from "@repo/knowledge-base";

import { linkState, readState } from "../app/journey.ts";
import { releases } from "../app/releases.ts";

await test("updates link to verified runs in descending UTC order and real atlas destinations", () => {
  let previous = Infinity;
  const seen = new Set<string>();
  for (const { run, verified, updates } of releases) {
    assert.match(run, /^[0-9]+$/);
    assert.ok(!seen.has(run));
    seen.add(run);
    const time = Date.parse(verified);
    assert.ok(verified.endsWith("Z") && time < previous);
    previous = time;
    assert.ok(updates.length);
    for (const {
      artwork: [id, kind],
      href,
    } of updates) {
      assert.equal(entries[id]?.kind, kind);
      if (href.startsWith("/?")) {
        const query = href.slice(2);
        const state = readState(new URLSearchParams(query), entries, studies);
        assert.equal(linkState(state).toString(), query);
      } else {
        assert.ok(["/practice", "/guide", "/evidence"].includes(href));
      }
    }
  }
});
