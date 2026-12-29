import assert from "node:assert/strict";
import test from "node:test";

import { claims, entries, studies } from "@repo/knowledge-base";
import { mechanisms } from "@repo/knowledge-base/mechanisms";
import { edges } from "@repo/knowledge-base/network";
import { predictions } from "@repo/knowledge-base/predictions";
import { sites } from "@repo/knowledge-base/sites";

import { claimMail } from "../app/claim-mail.ts";
import { claimReport } from "../app/claim-report.server.ts";
import { allClaims } from "../app/claims.ts";
import { search, searchable } from "../app/evidence-search.ts";
import { evidenceIndex } from "../app/evidence.server.ts";
import { diagramClaims, siteLinks, visualFor } from "../app/explore.ts";
import {
  predictions as lessonGuesses,
  readState,
  steps,
} from "../app/journey.ts";
import { linkedQuiz } from "../app/quiz.server.ts";

const items = evidenceIndex();
const index = searchable(items);

await test("the public index covers every source and citation in the current release", () => {
  const records = items.filter((item) => item.category === "Claims");
  assert.deepEqual(
    Object.fromEntries(records.map((item) => [item.id, item.claim])),
    allClaims,
  );
  const cited = new Set(
    items.flatMap((item) => ("claims" in item ? item.claims : [])),
  );
  assert.deepEqual(cited, new Set(Object.keys(allClaims)));
  const ids = (category: string) =>
    items.filter((item) => item.category === category).map((item) => item.id);
  assert.deepEqual(ids("Topics"), Object.keys(entries));
  assert.equal(
    items.flatMap((item) => ("guesses" in item ? item.guesses : [])).length,
    predictions.length + Object.keys(lessonGuesses).length,
  );
  assert.deepEqual(ids("Quizzes"), ["linked", ...studies.map((s) => s.id)]);
  assert.deepEqual(
    ids("Connections"),
    edges.map((e) => e.from + "/" + e.to),
  );
  assert.deepEqual(
    ids("Anatomy"),
    sites.map((s) => s.id),
  );
  assert.deepEqual(
    ids("Mechanisms"),
    mechanisms.map((m) => m.id),
  );
  assert.deepEqual(ids("Illustrations"), [
    "step=1",
    "step=2",
    "step=3",
    "step=4",
    "view=anatomy",
  ]);
  for (const item of items) {
    if (item.category === "Connections") {
      const edge = edges.find((e) => e.from === item.from && e.to === item.to)!;
      assert.deepEqual(item.claims, edge.claims);
      assert.equal(
        item.title,
        [entries[edge.from]!.title, edge.label, entries[edge.to]!.title].join(
          " ",
        ),
      );
    }
  }
});

await test("index links resolve to the intended topic, diagram or graded quiz", () => {
  for (const item of items) {
    if (!("href" in item)) continue;
    const state = readState(
      new URL(item.href, "https://atlas.example").searchParams,
      entries,
      studies,
    );
    if (item.category === "Quizzes") {
      const study = studies.find((s) => s.id === state.journey);
      const quiz = study?.quiz ?? linkedQuiz;
      assert.equal(item.id, study?.id ?? "linked");
      assert.equal(state.step, study ? study.topics.length + 1 : steps.length);
      assert.equal(item.prompt, quiz.prompt);
      assert.equal(item.correct, quiz.options[quiz.answer]);
      assert.equal(item.explanation, entries[quiz.topic]!.description);
      assert.deepEqual(item.hints, quiz.hints);
      assert.equal(item.summary, quiz.summary);
      assert.deepEqual(item.claims, [
        ...entries[quiz.topic]!.claims,
        ...quiz.feedbackClaims,
      ]);
      for (const claim of item.claims) assert.ok(claims[claim], claim);
      continue;
    }
    const visual = visualFor(state, state.topic);
    if (item.category === "Topics") {
      assert.equal(state.topic, item.id);
      const lesson = Object.entries(lessonGuesses).map(([step, guess]) => ({
        ...guess!,
        href: "/?step=" + step,
      }));
      const guesses = [
        ...predictions.map((guess) => ({ ...guess, href: "/practice" })),
        ...lesson,
      ].filter(({ topic }) => topic === item.id);
      assert.deepEqual(
        item.guesses.map(({ reveal, href }) => [reveal, href]),
        guesses.map(({ reveal, href }) => [reveal, href]),
      );
      assert.deepEqual(
        new Set(item.claims),
        new Set(
          [entries[item.id]!, ...guesses].flatMap(({ claims: refs }) => refs),
        ),
      );
    } else if (item.category === "Anatomy") {
      assert.equal(visual.kind, "site");
      assert.equal(visual.place.id, item.id);
      // Each phrase in the drawing brings the evidence for its connection.
      assert.deepEqual(
        new Set(item.claims),
        new Set(
          [visual.place, ...siteLinks(visual.place, entries)].flatMap(
            ({ claims: refs }) => refs,
          ),
        ),
      );
      assert.deepEqual(item.claims, diagramClaims(visual, entries));
      assert.deepEqual(
        item.regions.flatMap((r) => r.topics.map((t) => t.title)),
        visual.place.topics.map((id) => entries[id]!.title),
      );
    } else if (item.category === "Illustrations") {
      assert.ok(visual.kind === "linked" || visual.kind === "detail");
      assert.deepEqual(item.claims, diagramClaims(visual, entries));
      assert.ok(item.claims.length);
    } else {
      assert.equal(visual.kind, "mechanism");
      assert.equal(visual.mechanism.id, item.id);
      assert.equal(
        item.actors.map((actor) => actor.link).join(""),
        visual.mechanism.flow,
      );
      assert.deepEqual(item.claims, visual.mechanism.claims);
    }
  }
});

await test("search finds aliases, citations, locators, scope and accented terms", () => {
  assert.equal(search(index, " bCr ")[0]?.id, "bcr");
  assert.ok(search(index, "BCR").some((item) => item.id === "C-002"));
  for (const id of ["node", "binding", "step=2"]) {
    assert.ok(
      search(index, "BCR").some((item) => item.id === id),
      id,
    );
  }
  assert.ok(
    search(index, "CD4+ T cell").some((item) => item.id === "tcell/bcell"),
  );
  assert.equal(search(index, "c 716")[0]?.id, "C-716");
  assert.ok(search(index, "C-716").some((item) => item.id === "follicle"));
  assert.ok(search(index, "janeway").some((item) => item.id === "C-001"));
  assert.ok(search(index, "§3-14").some((item) => item.id === "C-801"));
  assert.ok(search(index, "excised mouse").some((item) => item.id === "C-008"));
  assert.deepEqual(search(index, "naive"), search(index, "naïve"));
  assert.deepEqual(search(index, "Peyer's"), search(index, "Peyer’s"));
  assert.equal(search(index, "   ").length, items.length);
  assert.deepEqual(search(index, "nonexistent-xyz"), []);
});

await test("a problem report quotes the current claim and its source", () => {
  const claim = claims["C-003"]!;
  const email = "support@example.org";
  const report = claimReport("C-003", { release: "abc123" });
  assert.ok(report);
  for (const value of ["C-003", "abc123", ...Object.values(claim)])
    assert.ok(report.text.includes(value), value);
  const mailto = new URL(claimMail(email, "C-003", report.text));
  assert.equal(mailto.pathname, email);
  assert.equal(
    mailto.searchParams.get("body"),
    report.text.replaceAll("\n", "\r\n"),
  );
  // Links must carry what the reader adds, not the original text.
  const edited = report.text + "Mouse & human +/# β-cells?\n100% wrong";
  assert.equal(
    new URL(claimMail(email, "C-003", edited)).searchParams.get("body"),
    edited.replaceAll("\n", "\r\n"),
  );
  const bare = claimReport("C-003", {});
  assert.ok(bare);
  assert.doesNotMatch(bare.text, /Release|undefined/);
});

await test("a problem report accepts only claims in the catalog", () => {
  for (const id of [
    null,
    "",
    "C-000",
    "c-003",
    "C-003 ",
    "__proto__",
    "constructor",
    '"><script>alert(1)</script>',
  ])
    assert.equal(claimReport(id, {}), undefined, String(id));
});
