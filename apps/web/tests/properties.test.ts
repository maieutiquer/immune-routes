import assert from "node:assert/strict";
import test from "node:test";

import { studies } from "@repo/knowledge-base";
import * as fc from "fast-check";

import { steps } from "../app/journey.ts";
import { decks } from "../app/practice.ts";
import {
  applyProgress,
  catalogVersion,
  isProgressChange,
  type ProgressChange,
  readProgress,
  type SavedProgress,
  startProgress,
} from "../app/progress.ts";
import { redirectApexDocument } from "../app/redirect.server.ts";

// Each run tries new random cases. A failure prints the smallest case found
// with a seed and path. Pass both to fc.assert to replay it, then keep the case
// as an ordinary test.
fc.configureGlobal({ numRuns: 1000 });

// Use only three journeys, so that most cases return to something already seen.
const journeys = [
  { id: "linked", topics: steps.slice(1).map(() => undefined) },
  ...studies.slice(0, 2),
];
const quizStep = new Map(
  journeys.map(({ id, topics }) => [id, topics.length + 1]),
);
const topics = journeys.flatMap((journey) => journey.topics).filter(Boolean);
const items = journeys.flatMap(({ id }) => ["journey-" + id, "quiz-" + id]);

// An older page can report an earlier revision than the one already saved.
// Any item can gain a revision later, so try every one with all of them.
const revision = fc.integer({ min: 1, max: catalogVersion });
const topicVisit = fc.record({ topic: fc.constantFrom(...topics), revision });
const opened = fc.dictionary(fc.constantFrom(...items), revision, {
  minKeys: 1,
  maxKeys: 2,
  noNullPrototype: true,
});

// The atlas names the journey with every step, and the quiz at the last one.
// A page opened before an edit can have the topics in another order.
const journeyStep = fc.constantFrom(...journeys).chain(({ id, topics }) =>
  fc
    .record({
      index: fc.nat({ max: topics.length }),
      version: revision,
      topicRevision: revision,
      finish: fc.boolean(),
      order: fc.constantFrom(topics, [...topics].reverse()),
    })
    .map(({ index, version, topicRevision, finish, order }): ProgressChange => {
      const topic = order[index];
      const quiz = index === topics.length;
      return {
        journey: id,
        step: index + 1,
        opened: {
          ["journey-" + id]: version,
          ...(quiz && { ["quiz-" + id]: version }),
        },
        ...(topic && { topic, revision: topicRevision }),
        ...(quiz && finish && { finish }),
      };
    }),
);

const actions = fc.array(
  fc.oneof(
    journeyStep,
    topicVisit,
    opened.map((visits) => ({ opened: visits })),
    fc
      .tuple(topicVisit, opened)
      .map(([visit, visits]) => ({ ...visit, opened: visits })),
  ),
  { maxLength: 30, size: "max" },
);

await test("saved progress keeps every visit, the latest step and any completion", async () => {
  await fc.assert(
    fc.property(actions, (changes) => {
      const start = startProgress();
      const seen: Record<string, number> = {};
      const reached: SavedProgress["journeys"] = {};
      let latest: string | undefined;
      let saved = start;
      for (const change of changes) {
        assert.ok(isProgressChange(change));
        const { journey, step, topic, finish } = change;
        const visits = { ...change.opened };
        if (topic) visits[topic] = change.revision ?? 1;
        for (const [id, version] of Object.entries(visits))
          seen[id] = Math.max(seen[id] ?? 0, version);

        const before = structuredClone(saved);
        const next = applyProgress(saved, change);
        assert.deepEqual(saved, before, "the earlier snapshot changed");
        // Returning the same object is what stops a needless write.
        assert.equal(applyProgress(next, change), next);
        saved = next;

        if (journey && step) {
          latest = journey;
          const finished = !!reached[journey]?.finished || !!finish;
          reached[journey] = { step, ...(topic && { topic }), finished };
        }
      }
      assert.deepEqual(saved.seen, seen);
      assert.equal(saved.latest, latest);
      // A study finds its place by topic if the order changes. Linked
      // recognition has no topics, so compare only its step and completion.
      const { linked, ...studied } = saved.journeys;
      const { linked: expected, ...expectedStudies } = reached;
      assert.deepEqual(studied, expectedStudies);
      assert.equal(linked?.step, expected?.step);
      assert.equal(linked?.finished, expected?.finished);
      assert.equal(saved.generation, start.generation);
      assert.equal(saved.baseline, start.baseline);
    }),
  );
});

await test("loading adds only the journeys and quizzes that older progress implies", async () => {
  await fc.assert(
    fc.property(actions, (changes) => {
      const current = changes.reduce<SavedProgress>(
        (saved, change) => applyProgress(saved, change),
        startProgress(),
      );
      // Older progress has the same checkpoints, but only topics count as seen.
      const older = {
        ...current,
        seen: Object.fromEntries(
          Object.entries(current.seen).filter(([id]) => !items.includes(id)),
        ),
      };
      for (const saved of [current, older]) {
        const seen = { ...saved.seen };
        for (const [id, { step, finished }] of Object.entries(saved.journeys)) {
          seen["journey-" + id] ??= 1;
          if (finished || step === quizStep.get(id)) seen["quiz-" + id] ??= 1;
        }
        const loaded = readProgress(JSON.stringify(saved));
        assert.deepEqual(loaded, { ...saved, seen });
        assert.deepEqual(readProgress(JSON.stringify(loaded)), loaded);
      }
    }),
  );
});

const apex = "https://immuneroutes.org";
const canonical = "https://www.immuneroutes.org";
// Written out here so that losing one from the app fails.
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

type Query = [string, string][];

// The atlas keeps its whole view. Three pages keep one valid parameter.
function kept(pathname: string, query: Query): Query {
  if (pathname === "/") return query.filter(([key]) => shared.includes(key));
  const first = (name: string, valid: (value: string) => boolean) =>
    query
      .filter(([key]) => key === name)
      .slice(0, 1)
      .filter(([, value]) => valid(value));
  if (pathname === "/evidence" || pathname === "/contact")
    return first("claim", (id) => /^C-\d{3,}$/.test(id));
  if (pathname === "/practice")
    return first("deck", (id) => decks.some((deck) => deck.id === id));
  return [];
}

const text = fc.string({ unit: "binary", maxLength: 20 });
const pairs: fc.Arbitrary<Query> = fc.array(
  fc.oneof(
    fc.tuple(fc.constantFrom(...shared), text),
    fc.tuple(
      fc.constantFrom("code", "state", "token", "email", "next", "Step"),
      text,
    ),
    fc.tuple(
      fc.constant("claim"),
      fc.constantFrom(
        "C-001",
        "C-1234",
        "C-12",
        "c-001",
        "//unrelated.invalid",
      ),
    ),
    fc.tuple(
      fc.constant("deck"),
      fc.constantFrom(
        ...decks.map(({ id }) => id),
        "Innate",
        "//unrelated.invalid",
      ),
    ),
    fc.tuple(text, text),
  ),
  { maxLength: 12 },
);
const encode = (query: Query) => new URLSearchParams(query).toString();

await test("an atlas link keeps its own parameters exactly and drops the rest", async () => {
  await fc.assert(
    fc.property(pairs, (query) => {
      const target = follow("/?" + encode(query));
      assert.equal(target?.origin, canonical);
      assert.equal(target.pathname, "/");
      assert.deepEqual([...target.searchParams], kept("/", query));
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
      const target = follow(path + "?" + encode(query));
      assert.equal(target?.origin, canonical);
      assert.equal(target.pathname, "/" + page);
      assert.deepEqual([...target.searchParams], kept("/" + page, query));
    }),
  );
});

await test("no address on the apex leads to another site or an unlisted page", async () => {
  const known = new Set(["/", ...pages.map((page) => "/" + page)]);
  const address = fc
    .tuple(
      fc.oneof(
        fc.constantFrom("/", "//unrelated.invalid", "/\\unrelated.invalid"),
        fc.tuple(spelledPage, text).map(([{ path }, rest]) => path + rest),
        text.map((path) => "/" + path),
      ),
      fc.oneof(text, fc.webQueryParameters(), pairs.map(encode)),
    )
    .map(([path, query]) => path + "?" + query);
  await fc.assert(
    fc.property(address, (path) => {
      const target = follow(path);
      if (!target) return;
      const query = [...new URL(apex + path).searchParams];
      assert.equal(target.origin, canonical);
      assert.equal(target.username + target.password + target.hash, "");
      assert.ok(known.has(target.pathname), target.href);
      assert.deepEqual([...target.searchParams], kept(target.pathname, query));
    }),
  );
});
