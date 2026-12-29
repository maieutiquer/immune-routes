import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { allClaims } from "../apps/web/app/claims.ts";
import { publicOrigin } from "../apps/web/app/discovery.ts";
import { evidenceIndex } from "../apps/web/app/evidence.server.ts";
import { diagramClaims, visualFor } from "../apps/web/app/explore.ts";
import {
  journeyStep,
  linkState,
  predictions,
  readState,
  steps,
} from "../apps/web/app/journey.ts";
import { linkedQuiz } from "../apps/web/app/quiz.server.ts";
import { entries } from "../packages/knowledge-base/src/content.ts";

// Reviewers get a copy of these claims. A stale copy would waste their time and
// attach their judgement to wording that readers no longer see.
const page = readFileSync("docs/scientific-review.md", "utf8");
const [list = "", questions] = page.split("\n## Three open questions\n");
const items = list.split(/^### /m).slice(1);
const quizClaims = [
  ...(entries[linkedQuiz.topic]?.claims ?? []),
  ...linkedQuiz.feedbackClaims,
];

/** @param {string} text */
const claimIds = (text) => [...new Set(text.match(/C-\d+/g))].sort();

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

/** @param {string} line */
function expect(line) {
  assert.ok(list.includes(line), `Expected:\n${line}`);
}

await test("the review document quotes each claim with its current source and limit", () => {
  assert.ok(questions);
  assert.ok(items.length >= 10 && items.length <= 15);
  expect(`There are ${items.length} items`);
  for (const id of claimIds(page)) expect(record(id) + "\n");
});

await test("each review item opens the step it names and a view that cites its claims", () => {
  for (const item of items) {
    const [, label = "", link = ""] =
      item.match(/^\*\*Look at\*\* \[(.+)\]\((.+)\)$/m) ?? [];
    const url = new URL(link);
    assert.equal(url.origin + url.pathname, publicOrigin + "/");
    const state = readState(url.searchParams, entries);
    // An unknown step, view or topic would silently open something else.
    assert.equal(linkState(state).toString(), url.searchParams.toString());
    assert.match(label, new RegExp(`\\bstep ${state.step}\\b`));
    const cited = claimIds(item);
    const drawn = diagramClaims(visualFor(state, state.topic), entries);
    let shown = quizClaims;
    if (state.step === steps.length) {
      // A selected topic hides the quiz.
      assert.equal(state.topic, "");
    } else {
      const topics = state.topic
        ? [state.topic]
        : journeyStep(state.step).concepts;
      shown = [...drawn, ...topics.flatMap((id) => entries[id]?.claims ?? [])];
      assert.ok(
        state.topic || cited.some((id) => drawn.includes(id)),
        `${link} shows another drawing`,
      );
    }
    for (const id of cited) assert.ok(shown.includes(id), `${link} ${id}`);
  }
});

await test("the review document marks the current answers and pairs each hint with its option", () => {
  for (const [step, guess] of Object.entries(predictions))
    expect(
      `step ${step} asks “${guess?.prompt}” The answer marked correct is “${guess?.options[guess.answer]}”\n`,
    );
  expect(`The quiz asks “${linkedQuiz.prompt}”`);
  expect(
    linkedQuiz.options
      .map(
        (option, i) =>
          `- “${option}”${i === linkedQuiz.answer ? " This one is marked correct." : ""}\n`,
      )
      .join(""),
  );
  linkedQuiz.hints.forEach((hint, i) => {
    const order = ["first", "second", "third"][i];
    if (hint) expect(`- For the ${order} answer: “${hint}”\n`);
  });
  const evidence = items.find((item) => item.includes(linkedQuiz.prompt)) ?? "";
  assert.deepEqual(claimIds(evidence), [...new Set(quizClaims)].sort());
});

// Curly quotes inside an item are reserved for exact atlas text.
await test("each quotation in a review item is a complete text in the atlas", () => {
  const atlas = [
    JSON.stringify([evidenceIndex(), Object.values(predictions)]),
    ...[
      "packages/visualisations/src/Network.tsx",
      "apps/web/app/Playback.tsx",
    ].map((file) => readFileSync(file, "utf8")),
  ].join("\n");
  for (const item of items)
    for (const [, quote] of item.matchAll(/“([^”]+)”/g))
      assert.ok(atlas.includes(JSON.stringify(quote)), quote);
});
