import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { entries, studies } from "@repo/knowledge-base";

import { allClaims } from "../app/claims.ts";
import { evidenceIndex } from "../app/evidence.server.ts";
import { predictions } from "../app/journey.ts";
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
  }
});

await test("steps saved in one edition of Linked recognition open in another", () => {
  // Two steps with one speaker would share a saved place.
  assert.equal(new Set(linkedPlaces).size, linkedPlaces.length);
  assert.equal(linkedPlaces.at(-1), "quiz");
  const before = ["antigen", "bcell", "peptide", "mhc", "tcell", "quiz"];
  const after = ["mhc", "antigen", "peptide", "quiz"];
  for (const [from, to] of [
    [before, after],
    [after, before],
    [linkedPlaces, after],
  ] as const) {
    for (const [i, place] of from.entries()) {
      const quiz = place === "quiz" ? "quiz-linked" : undefined;
      const saved = applyProgress(
        startProgress(),
        {
          journey: "linked",
          step: i + 1,
          ...readingVisit(undefined, "linked", quiz),
        },
        from,
      );
      assert.equal(saved.journeys.linked?.topic, place);
      assert.ok(isSavedProgress(saved));
      const data = readProgress(JSON.stringify(saved));
      const index = to.indexOf(place);
      assert.equal(
        checkpoint(data, undefined, to)?.step,
        index >= 0 ? index + 1 : Math.min(i + 1, to.length - 1),
      );
      assert.equal(
        discovery("quiz-linked", data),
        quiz ? "Visited" : "Unvisited",
      );
      assert.equal(discovery(place, data), "Unvisited");
    }
  }
});

await test("a page opened before an edit saves the quiz only when it shows the quiz", () => {
  const longer = ["antigen", "bcell", "peptide", "mhc", "tcell", "quiz"];
  const shorter = ["antigen", "peptide", "mhc", "quiz"];
  for (const lesson of [longer, shorter]) {
    const quiz = applyProgress(
      startProgress(),
      {
        journey: "linked",
        step: 5,
        ...readingVisit(undefined, "linked", "quiz-linked"),
      },
      lesson,
    );
    assert.equal(checkpoint(quiz, undefined, lesson)?.step, lesson.length);
  }
  // The last explanation can have the number that the quiz has now.
  for (const lesson of [shorter, linkedPlaces]) {
    const change = { journey: "linked", step: lesson.length };
    const reading = readProgress(
      JSON.stringify(applyProgress(startProgress(), change, lesson)),
    );
    assert.equal(discovery("quiz-linked", reading), "Unvisited");
    assert.equal(
      checkpoint(reading, undefined, lesson)?.step,
      lesson.length - 1,
    );
  }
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

await test("a corrected claim marks every diagram that cites it as updated", () => {
  const readings = new Map<string, Set<string>>();
  function cite(reading: string, claims: string[]) {
    for (const id of claims)
      readings.set(id, (readings.get(id) ?? new Set()).add(reading));
  }
  for (const item of evidenceIndex()) {
    if (item.category === "Anatomy") cite("site-" + item.id, item.claims);
    if (item.category === "Mechanisms")
      cite("mechanism-" + item.id, item.claims);
    if (item.category === "Illustrations") cite("journey-linked", item.claims);
  }
  for (const guess of Object.values(predictions))
    cite("journey-linked", guess!.claims);
  const before = fingerprints();
  for (const [id, cited] of readings) {
    const claim = { ...allClaims[id]!, text: "Corrected wording" };
    const after = fingerprints(entries, { ...allClaims, [id]: claim });
    for (const reading of cited)
      assert.notEqual(after[reading], before[reading], id + " " + reading);
  }
  // These come from the labelled connections in the drawings.
  for (const [id, site] of [
    ["C-213", "site-follicle"],
    ["C-220", "site-skin"],
    ["C-309", "site-skin"],
    ["C-310", "site-skin"],
  ] as const)
    assert.ok(readings.get(id)?.has(site), id + " " + site);
  // The gut lists C-500 anyway, so only the phrase itself can change here.
  const renamed = fingerprints({
    ...entries,
    "peyer-patch": { ...entries["peyer-patch"]!, title: "Another title" },
  });
  assert.notEqual(renamed["site-gut"], before["site-gut"]);
  assert.equal(renamed["site-skin"], before["site-skin"]);
});
