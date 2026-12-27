import assert from "node:assert/strict";
import test from "node:test";

import { studies } from "@repo/knowledge-base";
import * as fc from "fast-check";

import { steps } from "../app/journey.ts";
import {
  applyProgress,
  catalogVersion,
  isProgressChange,
  type ProgressChange,
  readProgress,
  startProgress,
} from "../app/progress.ts";
import { redirectApexDocument } from "../app/redirect.server.ts";

// Each run tries new random cases. A failure prints the smallest case found
// with a seed and path. Pass both to fc.assert to replay it.

// Use only three journeys, so that most cases return to something already seen.
const journeys = [
  { id: "linked", topics: steps.slice(1).map(() => undefined) },
  ...studies.slice(0, 2),
];
const topics = journeys.flatMap((journey) => journey.topics).filter(Boolean);
const items = journeys.flatMap(({ id }) => ["journey-" + id, "quiz-" + id]);

// An older page can report an earlier revision than the one already saved.
const revision = fc.integer({ min: 1, max: catalogVersion });
const opened = fc.dictionary(fc.constantFrom(...items), revision, {
  minKeys: 1,
  maxKeys: 2,
  noNullPrototype: true,
});
const topicVisit = fc.record({
  topic: fc.constantFrom(...topics),
  revision,
});

const journeyStep = fc
  .constantFrom(...journeys)
  .chain((journey) =>
    fc.record({
      journey: fc.constant(journey),
      index: fc.nat({ max: journey.topics.length }),
      finish: fc.boolean(),
    }),
  )
  .map(({ journey, index, finish }) => {
    const topic = journey.topics[index];
    return {
      journey: journey.id,
      step: index + 1,
      ...(topic && { topic }),
      // Only the quiz at the end can finish a journey.
      ...(index === journey.topics.length && { finish }),
    };
  });

const action: fc.Arbitrary<ProgressChange> = fc.oneof(
  topicVisit,
  opened.map((visits) => ({ opened: visits })),
  journeyStep,
  fc
    .tuple(journeyStep, opened)
    .map(([step, visits]) => ({ ...step, opened: visits })),
);
const actions = fc.array(action, { maxLength: 30 });

await test("saved progress keeps every visit, the latest step and any completion", async () => {
  await fc.assert(
    fc.property(actions, (changes) => {
      const start = startProgress();
      const seen: Record<string, number> = {};
      const reached: Record<string, { step: number; finished: boolean }> = {};
      let latest: string | undefined;
      let saved = start;
      for (const change of changes) {
        assert.ok(isProgressChange(change));
        const visits = { ...change.opened };
        if (change.topic) visits[change.topic] = change.revision ?? 1;
        for (const [id, version] of Object.entries(visits))
          seen[id] = Math.max(seen[id] ?? 0, version);
        if (change.journey && change.step) {
          latest = change.journey;
          reached[latest] = {
            step: change.step,
            finished: !!reached[latest]?.finished || !!change.finish,
          };
        }
        const before = structuredClone(saved);
        const next = applyProgress(saved, change);
        assert.deepEqual(saved, before, "the earlier snapshot changed");
        // Returning the same object is what stops a needless write.
        assert.equal(applyProgress(next, change), next);
        saved = next;
      }
      assert.deepEqual(saved.seen, seen);
      assert.equal(saved.latest, latest);
      assert.deepEqual(
        Object.fromEntries(
          Object.entries(saved.journeys).map(([id, { step, finished }]) => [
            id,
            { step, finished },
          ]),
        ),
        reached,
      );
      assert.equal(saved.generation, start.generation);
      assert.equal(saved.baseline, start.baseline);
    }),
  );
});

await test("loading saved progress loses nothing and settles after one read", async () => {
  await fc.assert(
    fc.property(actions, (changes) => {
      const saved = changes.reduce(applyProgress, startProgress());
      const loaded = readProgress(JSON.stringify(saved));
      assert.ok(loaded);
      const { seen, ...rest } = loaded;
      const { seen: earlier, ...expected } = saved;
      assert.deepEqual(rest, expected);
      assert.deepEqual({ ...seen, ...earlier }, seen);
      assert.deepEqual(readProgress(JSON.stringify(loaded)), loaded);
    }),
  );
});

const apex = "https://immuneroutes.org";
const canonical = "https://www.immuneroutes.org";
// Written out so that a change to the allowed list has to be made here too.
const shared = [
  "journey",
  "step",
  "view",
  "topic",
  "scene",
  "map",
  "site",
  "evidence",
];
const pages = [
  "privacy",
  "terms",
  "contact",
  "science",
  "evidence",
  "guide",
  "practice",
  "engineering",
  "releases",
];

function follow(path: string) {
  process.env.APP_ENV = "production";
  const response = redirectApexDocument(new Request(apex + path));
  const location = response?.headers.get("location");
  return location ? new URL(location) : undefined;
}

const text = fc.string({ unit: "binary", maxLength: 20 });
const pairs = fc.array(
  fc.tuple(
    fc.oneof(
      fc.constantFrom(...shared),
      fc.constantFrom("code", "state", "token", "next", "Step", "topic[]"),
      text,
    ),
    text,
  ),
  { maxLength: 12 },
);

await test("an atlas link keeps its own parameters exactly and drops the rest", async () => {
  await fc.assert(
    fc.property(pairs, (query) => {
      const target = follow("/?" + new URLSearchParams(query).toString());
      assert.equal(target?.origin, canonical);
      assert.equal(target.pathname, "/");
      assert.deepEqual(
        [...target.searchParams],
        query.filter(([key]) => shared.includes(key)),
      );
    }),
  );
});

// Vary the case, percent-encode any letter and add trailing slashes.
const spelledPage = fc.constantFrom(...pages).chain((page) =>
  fc
    .tuple(
      fc.array(fc.constantFrom("lower", "upper", "encoded"), {
        minLength: page.length,
        maxLength: page.length,
      }),
      fc.nat({ max: 3 }),
    )
    .map(([styles, slashes]) => {
      const spelled = Array.from(page, (letter, index) => {
        if (styles[index] === "upper") return letter.toUpperCase();
        if (styles[index] === "encoded")
          return "%" + letter.charCodeAt(0).toString(16);
        return letter;
      });
      return { page, path: "/" + spelled.join("") + "/".repeat(slashes) };
    }),
);

await test("a public page redirects however its address is written", async () => {
  await fc.assert(
    fc.property(spelledPage, pairs, ({ page, path }, query) => {
      const target = follow(path + "?" + new URLSearchParams(query).toString());
      assert.equal(target?.href, canonical + "/" + page);
    }),
  );
});

await test("no address on the apex leads to another site or an unlisted page", async () => {
  const path = fc.oneof(
    spelledPage.map((spelled) => spelled.path),
    fc.constantFrom("", "/", "//unrelated.invalid", "/\\unrelated.invalid"),
    fc.webPath(),
    text,
  );
  const suffix = fc.oneof(
    text,
    fc.webQueryParameters(),
    fc.constantFrom("claim=C-001", "deck=innate", "claim=//unrelated.invalid"),
  );
  const known = new Set(["/", ...pages.map((page) => "/" + page)]);
  const keys = new Set([...shared, "claim", "deck"]);
  await fc.assert(
    fc.property(path, suffix, (start, query) => {
      const target = follow("/" + start + "?" + query);
      if (!target) return;
      assert.equal(target.origin, canonical);
      assert.equal(target.username + target.password + target.hash, "");
      assert.ok(known.has(target.pathname), target.href);
      for (const key of target.searchParams.keys())
        assert.ok(keys.has(key), target.href);
    }),
  );
});
