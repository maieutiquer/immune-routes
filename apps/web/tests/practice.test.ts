import assert from "node:assert/strict";
import test from "node:test";

import { entries, studies } from "@repo/knowledge-base";
import { predictions } from "@repo/knowledge-base/predictions";

import {
  advance,
  clueFor,
  collection,
  confusable,
  deal,
  deck,
  deckCards,
  decks,
  guessesFor,
  guests,
  introduce,
  maskClue,
  miss,
  nameCard,
  neighbours,
  optionsFor,
  readDeck,
  roundLength,
} from "../app/practice.ts";

const cards = Object.keys(deck);
const gap = "[…]";
const mask = (text: string, labels: string[]) =>
  maskClue(text, labels).join(gap);

await test("a clue hides every form of a name", () => {
  const labels = ["B-cell receptor", "BCR", "B cell receptor"];
  assert.equal(
    mask("The B-cell receptor (BCR) binds. B–cell receptors stay.", labels),
    gap + " binds. " + gap + " stay.",
  );
  assert.equal(
    mask("This macrophage moves. Two macrophages meet.", ["Macrophage"]),
    gap + " moves. Two " + gap + " meet.",
  );
  // The longest name goes first, so none of it is left behind.
  assert.equal(
    mask("A plasmacytoid dendritic cell rests.", [
      "Dendritic cell",
      "Plasmacytoid dendritic cell",
    ]),
    gap + " rests.",
  );
  assert.equal(
    mask("Many cytokines, one cytokine.", ["Cytokines"]),
    "Many " + gap + ", one " + gap + ".",
  );
  assert.equal(
    mask("It carries CD55, also called decay-accelerating factor. It works.", [
      "CD55",
      "Decay-accelerating factor",
    ]),
    "It carries " + gap + ". It works.",
  );
});

await test("a mask leaves other words alone", () => {
  assert.equal(mask("IgG and IgGx (a+b)", ["IgG"]), gap + " and IgGx (a+b)");
  assert.equal(mask("CD4+ T cells help.", ["CD4+ T cell"]), gap + " help.");
});

await test("no clue gives away its own answer", () => {
  // Words shared by many names, or by the subject of the clue.
  const common =
    /^(cell|cells|type|group|receptor|component|memory|helper|follicular|zone|innate|lymphoid|natural|bone|white|node|lymph|germinal|centre|light)$/;
  for (const id of cards) {
    const entry = entries[id]!;
    const clue = clueFor(id, entry);
    assert.ok(clue.join("").trim().length > 25, id);
    const visible = clue.join(gap);
    assert.ok(!visible.toLowerCase().includes(entry.title.toLowerCase()), id);
    for (const alias of entry.aliases)
      if (!deck[id]!.keep?.includes(alias))
        assert.deepEqual(maskClue(visible, [alias]), [visible], id);
    for (const word of entry.title.toLowerCase().split(/[\s-]+/))
      if (word.length > 3 && !common.test(word))
        assert.ok(
          !visible.toLowerCase().includes(word),
          id + " leaves " + word + " visible",
        );
    // Hidden and visible labels must still match the catalog.
    for (const label of deck[id]!.keep ?? [])
      assert.ok(entry.aliases.includes(label), id + " " + label);
    for (const label of deck[id]!.hide ?? [])
      assert.ok(maskClue(entry.description, [label]).length > 1, id + label);
  }
});

await test("topics that a reader could defend are never offered together", () => {
  const both = (a: string, b: string) => {
    assert.ok(entries[a] && entries[b], a + " " + b);
    assert.ok(confusable.has(a + " " + b), a + " " + b);
    assert.ok(confusable.has(b + " " + a), b + " " + a);
  };
  for (const id of ["th1", "th2", "th17", "tfh", "treg", "alpha-beta"])
    both("tcell", id);
  for (const id of ["cdc1", "cdc2", "pdc", "langerhans", "fdc"])
    both("dendritic", id);
  both("bcell", "plasma");
  both("bcell", "memory-b");
  both("alpha-beta", "cd8");
  both("antibody", "igg");
  both("cytokines", "chemokines");
  both("germinal-centre", "light-zone");
  both("mhc", "mhc-i");
  both("basophil", "mast-cell");
  for (const pair of confusable)
    for (const id of pair.split(" ")) assert.ok(entries[id], id);
});

await test("each card has three options of one kind and one answer", () => {
  for (const id of cards)
    for (let seed = 0; seed < 25; seed++) {
      const options = optionsFor(
        id,
        entries,
        neighbours(id, studies),
        String(seed),
      );
      assert.equal(new Set(options).size, 3, id);
      assert.ok(options.includes(id), id);
      for (const option of options) {
        assert.equal(entries[option]!.kind, entries[id]!.kind);
        assert.ok(!confusable.has(id + " " + option), id + " " + option);
      }
    }
});

await test("the same seed gives the server and browser the same card", () => {
  const near = neighbours("nk", studies);
  assert.deepEqual(
    optionsFor("nk", entries, near, "a"),
    optionsFor("nk", entries, near, "a"),
  );
  assert.deepEqual(deal(cards, "a", 0), deal(cards, "a", 0));
  const orders = new Set(
    ["a", "b", "c", "d"].map((seed) => deal(cards, seed, 0).turns[0]!.id),
  );
  assert.ok(orders.size > 1);
  // The answer has no favourite position.
  const places = Array.from({ length: 60 }, (_, i) =>
    optionsFor("nk", entries, near, String(i)).indexOf("nk"),
  );
  assert.equal(new Set(places).size, 3);
});

await test("every deck fills a round and names only real topics", () => {
  const sections = new Set(studies.map((study) => study.section));
  assert.deepEqual(
    decks.flatMap(({ section }) => section ?? []),
    [...sections],
  );
  for (const { section } of decks) {
    const pool = deckCards(section, studies);
    assert.ok(pool.length >= roundLength, String(section));
    const { turns } = deal(pool, "seed", 3);
    assert.equal(new Set(turns.map(({ id }) => id)).size, roundLength);
  }
  for (const id of [...cards, ...Object.values(guests).flat()])
    assert.ok(entries[id] && deck[id], id);
  for (const { topic } of predictions) assert.ok(entries[topic], topic);
  assert.equal(readDeck(new URLSearchParams("deck=innate"))?.id, "innate");
  assert.equal(readDeck(new URLSearchParams("deck=toString")), undefined);
  assert.equal(readDeck(new URLSearchParams()), undefined);
});

await test("a second round deals new cards", () => {
  const ids = (n: number) => deal(cards, "a", n).turns.map(({ id }) => id);
  assert.equal(new Set([...ids(0), ...ids(1)]).size, roundLength * 2);
});

await test("a missed card returns once, after the new cards", () => {
  let round = deal(cards, "a", 0);
  const first = round.turns[0]!.id;
  round = miss(round);
  // A second try at the same card adds nothing.
  round = miss(round);
  assert.equal(round.turns.length, roundLength + 1);
  assert.deepEqual(round.turns.at(-1), { id: first, returning: true });
  round = nameCard(round, false);
  assert.equal(round.streak, 0);
  for (let i = 0; i < roundLength; i++) round = advance(nameCard(round, true));
  assert.equal(round.streak, roundLength);
  assert.equal(round.turns[round.at]?.id, first);
  round = miss(round);
  assert.equal(round.turns.length, roundLength + 1);
  round = advance(round);
  assert.equal(round.turns[round.at], undefined);
  assert.equal(collection(round)[0], first);
  assert.equal(collection(round).length, roundLength);
});

await test("another choice introduces itself in plain words", () => {
  assert.match(
    introduce("plasma", entries.plasma!),
    /^That’s the plasma cell: A plasma cell develops/,
  );
  for (const [id, name] of [
    ["igg", "That’s IgG: "],
    ["th1", "That’s the Th1 cell: "],
    ["langerhans", "That’s the Langerhans cell: "],
    ["cytokines", "Those are cytokines: "],
    ["antibody", "That’s an antibody: "],
    ["fc-receptor", "That’s the Fc receptor: "],
  ] as const)
    assert.ok(introduce(id, entries[id]!).startsWith(name), id);
  for (const id of cards)
    assert.match(introduce(id, entries[id]!), /: .{15,}[.?]$/s, id);
});

await test("every deck ends with a guess and every guess can come up", () => {
  const reachable = new Set<string>();
  for (const { section } of decks) {
    const pool = guessesFor(section, studies, predictions);
    assert.ok(pool.length, section ?? "Everything");
    if (section) for (const { id } of pool) reachable.add(id);
  }
  assert.deepEqual(
    predictions.filter(({ id }) => !reachable.has(id)).map(({ id }) => id),
    [],
  );
  assert.equal(
    guessesFor(null, studies, predictions).length,
    predictions.length,
  );
});
