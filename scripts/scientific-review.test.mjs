import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { allClaims } from "../apps/web/app/claims.ts";
import { publicOrigin } from "../apps/web/app/discovery.ts";
import { evidenceIndex } from "../apps/web/app/evidence.server.ts";
import { diagramClaims, visualFor } from "../apps/web/app/explore.ts";
import { linkState, readState } from "../apps/web/app/journey.ts";
import { entries } from "../packages/knowledge-base/src/content.ts";

// Reviewers get a copy of these claims. A stale copy would waste their time and
// attach their judgement to wording that readers no longer see.
const page = readFileSync("docs/scientific-review.md", "utf8");
const items = page
  .slice(0, page.indexOf("\n## Three open questions"))
  .split(/^### /m)
  .slice(1);

/** @param {string} id */
function record(id) {
  const claim = allClaims[id];
  assert.ok(claim, id);
  return [
    `[${id}](${publicOrigin}/evidence?claim=${id}) “${claim.text}”`,
    "",
    `- **Source** ${claim.source}, [${claim.locator}](${claim.url})`,
    `- **Limit on record** ${claim.limit}`,
  ].join("\n");
}

await test("the review document quotes each claim with its current source and limit", () => {
  assert.ok(items.length >= 10 && items.length <= 15);
  for (const id of new Set(page.match(/C-\d+/g)))
    assert.ok(page.includes(record(id)), `Expected:\n${record(id)}`);
});

await test("each review item opens a view that cites its claims", () => {
  for (const item of items) {
    const link = item.match(/^\*\*Look at\*\* \[.+\]\((.+)\)$/m)?.[1];
    assert.ok(link, item);
    const url = new URL(link);
    assert.equal(url.origin + url.pathname, publicOrigin + "/");
    const state = readState(url.searchParams, entries);
    // An unknown step, view or topic would silently open something else.
    assert.equal(linkState(state).toString(), url.searchParams.toString());
    const shown = [
      ...diagramClaims(visualFor(state, state.topic)),
      ...(entries[state.topic]?.claims ?? []),
    ];
    const cited = item.match(/C-\d+/g) ?? [];
    for (const id of cited) assert.ok(shown.includes(id), `${link} ${id}`);
  }
});

await test("each quotation in a review item is a complete text in the atlas", () => {
  const atlas = [
    JSON.stringify(evidenceIndex()),
    ...[
      "packages/visualisations/src/Network.tsx",
      "apps/web/app/Playback.tsx",
    ].map((file) => readFileSync(file, "utf8")),
  ].join("\n");
  for (const item of items) {
    const quotes = [...item.matchAll(/“([^”]+)”/g)];
    assert.ok(quotes.length, item);
    for (const [, quote] of quotes)
      assert.ok(atlas.includes(JSON.stringify(quote)), quote);
  }
});
