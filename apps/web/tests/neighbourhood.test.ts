import assert from "node:assert/strict";
import test from "node:test";

import { entries } from "@repo/knowledge-base";
import { edges } from "@repo/knowledge-base/network";

import { layout } from "../app/graph-layout.server.ts";
import { labelledLimit, neighbourhood } from "../app/neighbourhood.ts";
import { wrap } from "../app/topic-label.ts";

await test("every hop keeps published edge order and marks only the topic just left", () => {
  for (const [index, { from, to }] of edges.entries()) {
    for (const [focus, previous] of [
      [from, to],
      [to, from],
    ] as const) {
      const links = neighbourhood(focus, previous, [previous]);
      assert.deepEqual(
        links.filter((link) => link.previous),
        [{ index, id: previous, previous: true, lesson: true }],
      );
      assert.deepEqual(
        links.map((link) => link.index),
        edges.flatMap((e, i) =>
          e.from === focus || e.to === focus ? [i] : [],
        ),
      );
    }
  }
});

await test("lesson and history marks leave dense neighbourhoods in place without inventing adjacency", () => {
  const links = neighbourhood("bcell", "scid", ["plasma", "memory-b", "c3b"]);
  assert.ok(links.length > labelledLimit);
  assert.deepEqual(
    links.map((link) => link.id),
    neighbourhood("bcell").map((link) => link.id),
  );
  assert.deepEqual(
    links.filter((link) => link.lesson).map((link) => link.id),
    ["plasma", "memory-b"],
  );
  assert.ok(!links.some((link) => link.id === "c3b"));
  assert.ok(!neighbourhood("bcell", "c3b").some((link) => link.previous));
});

await test("the map names its best connected cells first", () => {
  const degree = (id: string) =>
    edges.filter(({ from, to }) => from === id || to === id).length;
  const named = Object.keys(layout).filter(
    (id) => layout[id]!.name?.level === 1,
  );
  assert.ok(named.length >= 8 && named.length <= 10);
  assert.ok(named.every((id) => entries[id]!.kind === "Cell"));
  for (const id of ["bcell", "tcell", "macrophage", "cd8"])
    assert.ok(named.includes(id), id + " " + degree(id));
});

await test("wrapped labels stay within the limit without a lone last word", () => {
  assert.deepEqual(wrap("can modify tags in", 16), ["can modify", "tags in"]);
  assert.deepEqual(wrap("Phagocytosis", 8), ["Phagocytosis"]);
});
