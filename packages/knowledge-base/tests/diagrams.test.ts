import assert from "node:assert/strict";
import test from "node:test";

import { claims, entries } from "../src/content.ts";
import {
  mechanismClaims,
  mechanismFor,
  mechanisms,
} from "../src/mechanisms.ts";
import { edges, networkClaims } from "../src/network.ts";
import { predictionClaims, predictions } from "../src/predictions.ts";
import { siteClaims, siteFor, sites } from "../src/sites.ts";
import { validateContent } from "../src/validate.ts";

await test("the labelled network has no duplicate pairs or unreachable topics", () => {
  const seen = new Set<string>();
  const peers = new Map(
    Object.keys(entries).map((id) => [id, new Set<string>()]),
  );
  for (const { from, to, label } of edges) {
    assert.notEqual(from, to);
    assert.ok(label.trim());
    const key = [from, to].sort().join("/");
    assert.ok(!seen.has(key), key);
    seen.add(key);
    peers.get(from)!.add(to);
    peers.get(to)!.add(from);
  }
  const reached = new Set(["bcell"]);
  for (const id of reached)
    for (const next of peers.get(id)!) reached.add(next);
  assert.deepEqual(reached, new Set(Object.keys(entries)));
});

await test("each concept has an anatomical setting and a unique illustrated mechanism", () => {
  const ids = Object.keys(entries);
  for (const id of ids) {
    assert.ok(siteFor(id).topics.includes(id), id);
    assert.ok(mechanismFor(id).topics.includes(id), id);
  }
  assert.deepEqual(mechanisms.flatMap((m) => m.topics).sort(), ids.sort());
  for (const registry of [sites, mechanisms]) {
    assert.equal(
      new Set(registry.map((item) => item.id)).size,
      registry.length,
    );
    for (const item of registry) {
      assert.ok(item.title.trim() && item.topics.length);
      assert.equal(new Set(item.topics).size, item.topics.length, item.id);
      for (const id of item.topics) assert.ok(Object.hasOwn(entries, id), id);
    }
  }
  for (const s of sites) {
    assert.equal(siteFor(s.topics[0]!).id, s.id);
    for (const [label, x, y, topics] of s.points) {
      assert.ok(
        label.trim() && topics.length && x > 0 && x < 840 && y > 0 && y < 560,
      );
    }
  }
  for (const m of mechanisms) {
    assert.ok(m.caption.trim());
    assert.equal(m.flow.length, m.actors.length - 1, m.id);
    assert.match(m.flow, /^[<>·+]*$/);
  }
});

await test("each connection and scene cites registered evidence and every claim is used", () => {
  const all = {
    ...claims,
    ...networkClaims,
    ...siteClaims,
    ...mechanismClaims,
    ...predictionClaims,
  };
  assert.equal(
    Object.keys(all).length,
    [
      claims,
      networkClaims,
      siteClaims,
      mechanismClaims,
      predictionClaims,
    ].reduce((n, c) => n + Object.keys(c).length, 0),
  );
  assert.deepEqual(
    validateContent(entries, all, [
      ...edges,
      ...sites,
      ...mechanisms,
      ...predictions,
    ]),
    [],
  );
});

await test("killing infected cells opens beside the airway and stays available in autoimmunity", () => {
  for (const id of ["cd8", "cell-mediated"]) {
    assert.equal(siteFor(id).id, "airway");
    const islet = sites.find((site) => site.id === "islet")!;
    assert.ok(islet.topics.includes(id), id);
  }
});

await test("each prediction offers three comparable choices about a known topic", () => {
  assert.equal(
    new Set(predictions.map(({ id }) => id)).size,
    predictions.length,
  );
  let longest = 0;
  for (const { id, topic, prompt, options, answer, reveal } of predictions) {
    assert.match(id, /^[a-z][a-z0-9-]*$/);
    assert.ok(Object.hasOwn(entries, topic), id);
    assert.ok(prompt.trim() && reveal.trim(), id);
    assert.equal(options.length, 3, id);
    assert.equal(new Set(options).size, 3, id);
    assert.ok(
      options.every((option) => option.trim()),
      id,
    );
    assert.ok(Number.isInteger(answer) && options[answer], id);
    const lengths = options.map((option) => option.length);
    assert.ok(Math.max(...lengths) - Math.min(...lengths) <= 12, id);
    if (options.every((o, i) => i === answer || o.length < lengths[answer]!))
      longest++;
  }
  assert.ok(longest <= predictions.length / 3);
});

await test("landmarks separate source, transport and target cells", () => {
  const marker = (id: string) =>
    siteFor(id).points.find((point) => point[3].includes(id))!;
  assert.equal(marker("plasma")[0], "Plasma cell");
  assert.ok(marker("plasma")[2] > marker("pigr")[2]);
  assert.equal(marker("apoptosis")[0], "Tumour cells");
  assert.notEqual(marker("apoptosis"), marker("cd8"));
});
