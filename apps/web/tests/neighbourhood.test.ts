import assert from "node:assert/strict";
import test from "node:test";

import { entries } from "@repo/knowledge-base";
import { edges } from "@repo/knowledge-base/network";

import { layout } from "../app/graph-layout.server.ts";
import { maxNeighbours, neighbourhood } from "../app/neighbourhood.ts";
import { wrap } from "../app/topic-label.ts";

await test("every hop keeps the published relationship visible in either direction", () => {
  for (const [index, { from, to }] of edges.entries()) {
    for (const [focus, previous] of [
      [from, to],
      [to, from],
    ] as const) {
      const links = neighbourhood(focus, previous, Object.keys(entries));
      assert.equal(links[0]?.id, previous);
      assert.equal(links[0]?.index, index);
      assert.equal(links.filter((link) => link.previous).length, 1);
      assert.deepEqual(
        new Set(links.map((link) => link.index)),
        new Set(
          edges.flatMap((e, i) =>
            e.from === focus || e.to === focus ? [i] : [],
          ),
        ),
      );
    }
  }
});

await test("lesson links follow the incoming edge without inventing adjacency", () => {
  const links = neighbourhood("bcell", "scid", ["plasma", "memory-b", "c3b"]);
  assert.ok(links.length > maxNeighbours);
  assert.deepEqual(
    links.slice(0, 3).map((link) => link.id),
    ["scid", "plasma", "memory-b"],
  );
  assert.ok(!links.some((link) => link.id === "c3b"));
  assert.ok(!neighbourhood("bcell", "c3b").some((link) => link.previous));
});

await test("backtracking on a dense topic keeps both the last centre and the next return point visible", () => {
  const links = neighbourhood("bcell", "scid", ["plasma", "memory-b"], "cd40");
  assert.deepEqual(
    links.slice(0, 2).map((link) => link.id),
    ["scid", "cd40"],
  );
  assert.deepEqual(
    links.filter((link) => link.previous).map((link) => link.id),
    ["scid"],
  );
  assert.ok(
    !neighbourhood("bcell", "scid", [], "c3b").some(
      (link) => link.id === "c3b",
    ),
  );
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
