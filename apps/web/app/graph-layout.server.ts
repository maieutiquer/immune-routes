import { entries, type Entry } from "@repo/knowledge-base";
import { edges } from "@repo/knowledge-base/network";

import { requiredItem } from "./catalog.ts";
import { shortTitle, wrap } from "./topic-label.ts";

// Deterministic spring layout, in illustration coordinates. Run once on the
// server so hydration, bookmarks and reduced-motion views get the same map.
function positionTopics(catalog: Record<string, Entry>) {
  const ids = Object.keys(catalog);
  const nodes = ids.map((id, i) => {
    const angle = i * 2.399963;
    const d = Math.sqrt((i + 1) / ids.length);
    return {
      id,
      x: 420 + 375 * d * Math.cos(angle),
      y: 280 + 240 * d * Math.sin(angle),
      r: catalog[id]!.kind === "Cell" ? 20 : 11,
      dx: 0,
      dy: 0,
    };
  });
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const pairs = edges.map(
    ({ from, to }) =>
      [requiredItem(byId, from), requiredItem(byId, to)] as const,
  );
  // Start with long-range repulsion. Finish with only collision resolution.
  for (let tick = 0; tick < 205; tick++) {
    const heat = Math.max(0, 1 - tick / 145);
    for (const n of nodes) {
      n.dx = (420 - n.x) * 0.012 * heat;
      n.dy = (280 - n.y) * 0.048 * heat;
    }
    for (const [a, b] of pairs) {
      const x = b.x - a.x,
        y = b.y - a.y;
      const d = Math.sqrt(x * x + y * y) || 1;
      const pull = (0.07 * heat * (d - 56)) / d;
      a.dx += pull * x;
      a.dy += pull * y;
      b.dx -= pull * x;
      b.dy -= pull * y;
    }
    for (const [i, a] of nodes.entries()) {
      for (let j = 0; j < i; j++) {
        const b = nodes[j]!;
        const x = b.x - a.x,
          y = b.y - a.y;
        const d = Math.sqrt(x * x + y * y) || 1;
        const overlap = a.r + b.r + 13 - d;
        const push = (Math.max(0, overlap) * 0.38 + (heat * 41) / (d + 2)) / d;
        a.dx -= push * x;
        a.dy -= push * y;
        b.dx += push * x;
        b.dy += push * y;
      }
    }
    for (const n of nodes) {
      const step = Math.min(1, 12 / (Math.hypot(n.dx, n.dy) || 1));
      n.x = Math.max(22 + n.r, Math.min(818 - n.r, n.x + n.dx * step));
      n.y = Math.max(19 + n.r, Math.min(541 - n.r, n.y + n.dy * step));
    }
  }
  return nodes.map(({ id, x, y, r }) => ({
    id,
    x: Math.round(x),
    y: Math.round(y),
    r,
  }));
}

type Side = "below" | "above" | "right" | "left";
type Box = { left: number; right: number; top: number; bottom: number };
type Name = { lines: string[]; side: Side; level: 1 | 2 | 3 };

function meets(a: Box, b: Box) {
  return (
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
  );
}

// Names stay at reading size while the map grows, so more of them fit at each
// level of zoom. Sizes are the largest that explore.css uses at that level.
// Text is anchored at the node, which keeps smaller text inside its box.
const levels = [
  { level: 1, size: 25, count: 9 },
  { level: 2, size: 12.5, count: 33 },
  { level: 3, size: 8, count: Infinity },
] as const;
const sides = ["below", "above", "right", "left"] as const;

function nameTopics(
  nodes: ReturnType<typeof positionTopics>,
  catalog: Record<string, Entry>,
) {
  const degree = new Map<string, number>();
  for (const { from, to } of edges)
    for (const id of [from, to]) degree.set(id, (degree.get(id) ?? 0) + 1);
  const byDegree = [...nodes].sort(
    (a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0),
  );
  const isCell = ({ id }: { id: string }) => catalog[id]!.kind === "Cell";
  // Cells first. They are what a reader scans this map for.
  const queue = [
    ...byDegree.filter(isCell),
    ...byDegree.filter((node) => !isCell(node)),
  ];
  const names = new Map<string, Name>();

  function boxFor(id: string, { lines, side }: Name, size: number): Box {
    const { x, y, r } = nodes.find((node) => node.id === id)!;
    const width = Math.max(...lines.map((line) => line.length)) * size * 0.6;
    const height = lines.length * size;
    const reach = r + 6;
    const left =
      side === "right"
        ? x + reach
        : side === "left"
          ? x - reach - width
          : x - width / 2;
    const top =
      side === "below"
        ? y + reach
        : side === "above"
          ? y - reach - height
          : y - height / 2;
    return { left, right: left + width, top, bottom: top + height };
  }

  for (const { level, size, count } of levels) {
    const taken = Array.from(names, ([id, name]) => boxFor(id, name, size));
    for (const node of queue) {
      if (names.size >= count) break;
      if (names.has(node.id)) continue;
      const lines = wrap(shortTitle(node.id, catalog[node.id]!.title), 14);
      const best = sides
        .map((side) => {
          const name: Name = { lines, side, level };
          const box = boxFor(node.id, name, size);
          // Prefer the side that covers the fewest topics.
          const covered = nodes.filter(({ id, x, y, r }) => {
            const inset = r * 0.7;
            return (
              id !== node.id &&
              meets(box, {
                left: x - inset,
                right: x + inset,
                top: y - inset,
                bottom: y + inset,
              })
            );
          });
          return { name, box, covered: covered.length };
        })
        .filter(
          ({ box }) =>
            box.left > 4 &&
            box.right < 836 &&
            box.top > 4 &&
            box.bottom < 556 &&
            !taken.some((other) => meets(box, other)),
        )
        .sort((a, b) => a.covered - b.covered)[0];
      if (!best) continue;
      names.set(node.id, best.name);
      taken.push(best.box);
    }
  }
  return names;
}

function layoutMap(catalog: Record<string, Entry>) {
  const nodes = positionTopics(catalog);
  const names = nameTopics(nodes, catalog);
  return Object.fromEntries(
    nodes.map(({ id, x, y, r }) => [id, { x, y, r, name: names.get(id) }]),
  );
}
export type Layout = ReturnType<typeof layoutMap>;

export const layout = layoutMap(entries);
