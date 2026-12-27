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
import {
  applyProgress,
  catalogVersion,
  isSavedProgress,
  linkedPlaces,
  type Progress,
  readProgress,
  startProgress,
} from "../app/progress.ts";
import { readingVisit } from "../app/visits.ts";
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

// The journeys of a reader, exactly as an earlier version stored them.
function stored(journeys: Progress["journeys"]) {
  return readProgress(JSON.stringify({ ...startProgress(), journeys }))!;
}

await test("a saved quiz stays the quiz when a study changes", () => {
  const edits = {
    inserted: ["a", "new", "b", "c"],
    deleted: ["a", "c"],
    reordered: ["c", "a", "b"],
  };
  for (const finished of [false, true]) {
    const quiz = stored({ example: { step: 4, finished } });
    const reading = stored({ example: { step: 3, topic: "c", finished } });
    assert.equal(discovery("quiz-example", quiz), "Visited");
    assert.equal(
      discovery("quiz-example", reading),
      finished ? "Visited" : "Unvisited",
    );
    for (const [edit, topics] of Object.entries(edits)) {
      const study = { id: "example", title: "Example", topics };
      const count = topics.length + 1;
      assert.deepEqual(
        checkpoint(quiz, study),
        { step: count, count, finished },
        edit,
      );
      assert.deepEqual(
        checkpoint(reading, study),
        { step: topics.indexOf("c") + 1, count, finished },
        edit,
      );
    }
  }
});

await test("a topic that left the study never sends its reader to the quiz", () => {
  const study = { id: "example", title: "Example", topics: ["a", "b"] };
  for (const [step, expected] of [
    [1, 1],
    [3, 2],
    [9, 2],
  ] as const) {
    const data = stored({ example: { step, topic: "gone", finished: false } });
    assert.equal(checkpoint(data, study)?.step, expected);
    assert.equal(discovery("quiz-example", data), "Unvisited");
  }
});

await test("a saved place in Linked recognition survives changes to the lesson", () => {
  // Two steps with one speaker would share a saved place.
  assert.equal(new Set(linkedPlaces).size, linkedPlaces.length);
  const lessons = {
    current: ["antigen", "bcell", "peptide", "mhc", "quiz"],
    inserted: ["antigen", "bcell", "peptide", "mhc", "new", "quiz"],
    deleted: ["antigen", "peptide", "mhc", "quiz"],
    reordered: ["bcell", "antigen", "mhc", "peptide", "quiz"],
  };
  for (const [edit, lesson] of Object.entries(lessons)) {
    const count = lesson.length;
    for (const finished of [false, true]) {
      // Earlier versions saved only the number of the step.
      const quiz = stored({ linked: { step: 5, finished } });
      const reading = stored({ linked: { step: 4, finished } });
      assert.deepEqual(
        checkpoint(quiz, undefined, lesson),
        { step: count, count, finished },
        edit,
      );
      assert.equal(discovery("quiz-linked", quiz), "Visited");
      assert.equal(
        checkpoint(reading, undefined, lesson)?.step,
        lesson.indexOf("mhc") + 1,
        edit,
      );
      assert.equal(
        discovery("quiz-linked", reading),
        finished ? "Visited" : "Unvisited",
      );
    }
    // Every step saved after the change reads back as itself.
    for (const [i, place] of lesson.entries()) {
      const saved = applyProgress(
        startProgress(),
        { journey: "linked", step: i + 1 },
        lesson,
      );
      assert.ok(isSavedProgress(saved));
      const data = readProgress(JSON.stringify(saved));
      assert.equal(checkpoint(data, undefined, lesson)?.step, i + 1, edit);
      assert.equal(
        discovery("quiz-linked", data),
        place === "quiz" ? "Visited" : "Unvisited",
        edit + " " + place,
      );
      assert.equal(discovery(place, data), "Unvisited");
    }
  }
  // A page opened before the change still calls its quiz step five.
  const late = applyProgress(
    startProgress(),
    {
      journey: "linked",
      step: 5,
      ...readingVisit(undefined, "linked", "quiz-linked"),
    },
    lessons.inserted,
  );
  assert.equal(checkpoint(late, undefined, lessons.inserted)?.step, 6);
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
