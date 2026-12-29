import assert from "node:assert/strict";
import test from "node:test";

import { entries, studies } from "@repo/knowledge-base";

import { discovery } from "../app/learning.ts";
import { inCatalog } from "../app/progress.server.ts";
import {
  applyProgress,
  type Attempt,
  attemptFits,
  catalogVersion,
  isProgressChange,
  isSavedProgress,
  readProgress,
  startProgress,
} from "../app/progress.ts";
import { readingVisit } from "../app/visits.ts";
import { fingerprints } from "../scripts/update-revisions.ts";

await test("detours and revision updates preserve the intentional checkpoint", () => {
  const empty = startProgress();
  const reading = applyProgress(empty, {
    journey: "complement",
    step: 4,
    topic: "c3b",
    revision: 1,
  });
  assert.equal(empty.latest, undefined);
  assert.equal(reading.latest, "complement");
  assert.deepEqual(reading.seen, { c3b: 1 });
  const detour = applyProgress(reading, { topic: "phagocytosis", revision: 2 });
  assert.equal(detour.journeys, reading.journeys);
  assert.equal(
    applyProgress(detour, { topic: "phagocytosis", revision: 1 }),
    detour,
  );
  assert.deepEqual(detour.seen, { c3b: 1, phagocytosis: 2 });
  const completed = applyProgress(detour, {
    journey: "complement",
    step: 7,
    finish: true,
  });
  assert.equal(completed.journeys.complement?.finished, true);
  assert.equal(
    applyProgress(completed, { journey: "complement", step: 1 }).journeys
      .complement?.finished,
    true,
  );
  assert.notEqual(startProgress().generation, completed.generation);
  assert.ok(isSavedProgress(completed));
});

await test("progress cannot contain quiz answers, arbitrary IDs or impossible steps", () => {
  for (const change of [
    {},
    { journey: "linked" },
    { topic: "__proto__" },
    { topic: "constructor" },
    { step: 2 },
    { opened: {} },
    { opened: { "site-node": -1 } },
    { opened: { "quiz-linked": 1, answer: "a" } },
    { opened: { "quiz-linked": 1, "site-node": 1, "journey-linked": 1 } },
    { topic: "bcell", answer: 0 },
    { topic: "bcell", revision: catalogVersion + 1 },
    { journey: "linked", step: 1.5 },
    { journey: "linked", step: 2, finish: "yes" },
  ])
    assert.equal(isProgressChange(change), false);
  for (const change of [
    { journey: "linked", step: 6 },
    { journey: "unknown", step: 1 },
    { topic: "unknown" },
    { opened: { "quiz-unknown": 1 } },
    { opened: { macrophage: 1 } },
    { opened: { answer: 1 } },
    { journey: "defences", step: 1, topic: "c3b" },
    { journey: "linked", step: 2, finish: true },
  ])
    assert.equal(inCatalog(change), false);
  // A page opened before an edit can give the quiz any other number, but it
  // has to name the quiz of that journey and no topic.
  for (const journey of ["linked", "defences"]) {
    for (const finish of [undefined, true]) {
      const change = { journey, step: 9, finish };
      const quiz = readingVisit(undefined, journey, "quiz-" + journey);
      const other = readingVisit(undefined, journey, "quiz-complement");
      assert.ok(inCatalog({ ...change, ...quiz }));
      assert.equal(inCatalog({ ...change, ...quiz, topic: "c3b" }), false);
      assert.equal(inCatalog({ ...change, ...other }), false);
    }
  }
  assert.equal(isSavedProgress(null), false);
  assert.equal(
    isSavedProgress({ ...startProgress(), seen: { constructor: 1 } }),
    false,
  );
  assert.equal(
    isSavedProgress({
      ...startProgress(),
      journeys: { linked: { step: -1, finished: false } },
    }),
    false,
  );
});

await test("the entire current catalog fits the private snapshot", () => {
  let all = startProgress();
  for (const topic of Object.keys(entries)) {
    assert.ok(isProgressChange({ topic }));
    assert.ok(inCatalog({ topic }));
    all = applyProgress(all, { topic });
  }
  for (const study of studies) {
    const change = { journey: study.id, step: 1, topic: study.topics[0] };
    assert.ok(isProgressChange(change));
    assert.ok(inCatalog(change));
    all = applyProgress(all, change);
  }
  all = applyProgress(all, { journey: "linked", step: 5, finish: true });
  for (const id of Object.keys(fingerprints())) {
    if (Object.hasOwn(entries, id)) continue;
    const change = readingVisit(undefined, undefined, id);
    assert.ok(isProgressChange(change) && inCatalog(change), id);
    all = applyProgress(all, change);
    assert.equal(discovery(id, all), "Visited");
  }
  assert.ok(isSavedProgress(all));
  assert.ok(Buffer.byteLength(JSON.stringify(all)) < 32768);
});

await test("opening a quiz or diagram preserves completion and the current checkpoint", () => {
  const prior = readProgress(
    JSON.stringify({
      ...startProgress(),
      latest: "linked",
      journeys: {
        linked: { step: 2, finished: true },
        complement: { step: 7, finished: false },
        defences: { step: 1, topic: "barrier", finished: false },
      },
    }),
  )!;
  assert.equal(discovery("quiz-complement", prior), "Visited");
  assert.equal(discovery("quiz-defences", prior), "Unvisited");
  const back = applyProgress(prior, {
    journey: "complement",
    step: 4,
    topic: "c3b",
  });
  assert.equal(discovery("quiz-complement", back), "Visited");
  assert.equal(discovery("journey-linked", prior), "Visited");
  assert.equal(discovery("quiz-linked", prior), "Visited");
  const opened = readingVisit(undefined, "defences", "quiz-defences");
  const next = applyProgress(prior, opened);
  assert.equal(next.latest, "linked");
  assert.equal(next.journeys, prior.journeys);
  assert.equal(applyProgress(next, opened), next);
  assert.equal(discovery("quiz-defences", next), "Visited");
  assert.equal(
    discovery("quiz-defences", next, {
      introduced: 1,
      revised: catalogVersion + 1,
    }),
    "Updated",
  );
  const diagram = applyProgress(
    next,
    readingVisit("node", undefined, "site-node"),
  );
  assert.equal(discovery("site-node", diagram), "Visited");
  assert.equal(discovery("node", diagram), "Visited");
  assert.equal(discovery("mechanism-binding", diagram), "Unvisited");
});

await test("a late reply finishes a journey only where the answer was sent", () => {
  const sent: Attempt = {
    owner: "sam",
    loading: false,
    generation: "a",
    epoch: 0,
  };
  const now = (change: Partial<Attempt>, from = sent) =>
    attemptFits(from, { ...sent, ...change });
  assert.equal(now({}), "keep");
  assert.equal(now({ owner: null, loading: false }), "wait");
  assert.equal(now({ loading: true, generation: undefined }), "wait");
  assert.equal(now({ owner: "riley" }), "drop");
  assert.equal(now({ generation: "b" }), "drop");
  assert.equal(now({ generation: undefined }), "drop");
  const early = { ...sent, loading: true, generation: undefined };
  assert.equal(now({}, early), "keep");
  assert.equal(now({ loading: true, generation: undefined }, early), "keep");
  assert.equal(now({ epoch: 1 }, early), "drop");
  // Saving started, or started and ended again, before the reply.
  const unsaved = { ...sent, generation: undefined };
  assert.equal(now({ generation: undefined }, unsaved), "keep");
  assert.equal(now({ generation: undefined, epoch: 2 }, unsaved), "drop");
  assert.equal(now({}, { ...sent, owner: null }), "drop");
});
