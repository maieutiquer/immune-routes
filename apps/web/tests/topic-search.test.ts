import assert from "node:assert/strict";
import test from "node:test";

import { entries, studies } from "@repo/knowledge-base";

import { findTopics, inGroup, topicGroups } from "../app/topic-search.ts";
import { swipeDirection } from "../app/use-step-swipe.ts";

const find = (query: string) => findTopics(entries, studies, query);

void test("everyday spellings lead to the matching topic first", () => {
  for (const [query, id] of [
    ["B cells", "bcell"],
    ["b-cell", "bcell"],
    ["helper t cells", "tcell"],
    ["MHC2", "mhc"],
    [" MHC–II ", "mhc"],
    ["neutrophils", "neutrophil"],
  ])
    assert.equal(find(query!)[0], id, query);
  assert.ok(find("PD1").length > 0);
  assert.notEqual(find("C3")[0], "ilc3");
});

void test("a word from an explanation finds topics after their names", () => {
  assert.ok(find("bacteria").length > 3);
  assert.deepEqual(find("zzzz"), []);
  assert.deepEqual(find("6-7"), []);
  // “car” is not a reason to open every cell that carries something.
  assert.deepEqual(find("car"), []);
});

void test("an empty search keeps the catalog order", () => {
  assert.deepEqual(find("  "), Object.keys(entries));
});

void test("every topic belongs to one library group", () => {
  for (const [id, entry] of Object.entries(entries))
    assert.equal(
      topicGroups.filter((group) => group !== "All" && inGroup(entry, group))
        .length,
      1,
      id,
    );
});

void test("a step swipe is long and mostly horizontal", () => {
  const from = { x: 200, y: 300, id: 1 };
  const to = (x: number, y: number) =>
    swipeDirection(from, { x: from.x + x, y: from.y + y, id: 1 });
  assert.equal(to(-90, 10), 1);
  assert.equal(to(90, -20), -1);
  assert.equal(to(-40, 0), 0);
  assert.equal(to(-90, 60), 0);
  assert.equal(to(5, 200), 0);
});
