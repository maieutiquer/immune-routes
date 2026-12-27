import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { entries, studies } from "@repo/knowledge-base";

import {
  checkpoint,
  continueReading,
  discovery,
  revisions,
} from "../app/learning.ts";
import { catalogVersion, type Progress } from "../app/progress.ts";
import {
  fingerprints,
  revisionFiles,
  update,
} from "../scripts/update-revisions.ts";

const initial: Progress = { baseline: 1, seen: {}, journeys: {} };
const revision = { introduced: 2, revised: 3, note: "Revised example" };

await test("new, unseen and revised topics are distinct from progress and completion", () => {
  assert.equal(discovery("c3b", null, revision), undefined);
  assert.equal(discovery("c3b", initial), "Unvisited");
  assert.equal(discovery("c3b", initial, revision), "New");
  assert.equal(
    discovery("c3b", { ...initial, baseline: 3 }, revision),
    "Unvisited",
  );
  assert.equal(
    discovery("c3b", { ...initial, seen: { c3b: 2 } }, revision),
    "Updated",
  );
  assert.equal(
    discovery("c3b", { ...initial, seen: { c3b: 3 } }, revision),
    "Visited",
  );
});

await test("reader content and published revisions agree", () => {
  for (const [path, content] of revisionFiles()) {
    assert.ok(
      readFileSync(path, "utf8") === content,
      "Run node apps/web/scripts/update-revisions.ts and commit both generated files",
    );
  }
  const ids = fingerprints();
  for (const id of [
    "macrophage",
    "journey-linked",
    "quiz-linked",
    "site-node",
    ...studies.flatMap(({ id }) => ["journey-" + id, "quiz-" + id]),
  ])
    assert.ok(ids[id]);
  for (const [id, change] of Object.entries(revisions)) {
    assert.ok(ids[id]);
    if (change.note !== undefined) assert.ok(change.note.trim());
    assert.ok(
      change.introduced >= 1 &&
        change.introduced <= change.revised &&
        change.revised <= catalogVersion,
    );
  }
});

await test("edits and additions get one new version and leave other visits intact", () => {
  const current = { topic: "a", quiz: "b", site: "new", journey: "unchanged" };
  const next = update(
    {
      version: 3,
      hashes: { topic: "old", quiz: "previous", journey: "unchanged" },
      editions: [
        ["quiz", 2, 3],
        ["journey", 1, 2],
      ],
    },
    current,
  );
  assert.equal(next.version, 4);
  assert.deepEqual(next.editions, [
    ["journey", 1, 2],
    ["quiz", 2, 4],
    ["site", 4, 4],
    ["topic", 1, 4],
  ]);
  assert.deepEqual(update(next, current), next);
});

await test("continue matches stable IDs after a reorder and handles missing routes", () => {
  const data = {
    ...initial,
    latest: "complement",
    journeys: { complement: { step: 2, topic: "c3b", finished: false } },
  };
  assert.equal(continueReading(data, studies)?.step, 4);
  assert.equal(continueReading(data, []), undefined);
  data.journeys.complement.finished = true;
  assert.equal(continueReading(data, studies), undefined);
  assert.equal(
    checkpoint(
      data,
      studies.find((s) => s.id === "complement"),
    )?.finished,
    true,
  );
});

await test("Linked recognition follows the explanations embedded in its steps", () => {
  const before = fingerprints();
  const after = fingerprints({
    ...entries,
    capture: { ...entries.capture!, description: "Different explanation" },
  });
  assert.notEqual(after["journey-linked"], before["journey-linked"]);
  assert.equal(after["journey-complement"], before["journey-complement"]);
});
