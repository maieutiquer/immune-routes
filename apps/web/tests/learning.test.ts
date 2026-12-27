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
