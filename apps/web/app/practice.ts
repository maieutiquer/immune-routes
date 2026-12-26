import type { Entry } from "@repo/knowledge-base";

type Catalog = Readonly<Record<string, Entry>>;
type Journey = { id: string; section: string; topics: string[] };

export const roundLength = 6;

const illustrated = ["bcell", "tcell", "bcr", "peptide", "mhc", "tcr"];

type Card = {
  // Names that appear in the description but not in the entry's title or
  // aliases, such as an abbreviation inside a longer name.
  hide?: string[];
  // Some aliases are search terms for something the topic uses or releases.
  // They are the useful part of the clue, so they stay visible.
  keep?: string[];
  // Leave later sentences for the answer when they give the name away.
  sentences?: number;
};

// Only entries whose masked description points to one option belong here.
// Leave out a topic if its description is about a different actor or if the
// answer can be read from what remains.
export const deck: Readonly<Record<string, Card>> = {
  bcell: {},
  tcell: {},
  ilc3: { keep: ["IL-22"] },
  macrophage: {},
  neutrophil: { keep: ["Pus"] },
  monocyte: {},
  nk: { hide: ["natural killer (NK) cell"] },
  dendritic: {},
  cd8: {},
  th1: { hide: ["Th1"], keep: ["Interferon gamma"] },
  th2: { hide: ["Th2"] },
  th17: { hide: ["Th17"] },
  tfh: {},
  plasma: {},
  "memory-b": {},
  "memory-t": { hide: ["memory cell"] },
  pdc: { keep: ["TLR7"] },
  cdc1: {},
  cdc2: { hide: ["dendritic cell"], keep: ["IL-12"] },
  langerhans: { keep: ["Epidermis"] },
  ilc1: { hide: ["innate lymphoid cell"] },
  ilc2: { sentences: 1 },
  basophil: {},
  "double-positive": { hide: ["thymocyte"] },
  "alpha-beta": { hide: ["alpha and beta"], sentences: 2 },
  mait: { keep: ["MR1", "Riboflavin"] },
  inkt: { keep: ["CD1d", "Glycolipid"] },
  "gamma-delta": {
    hide: ["gamma and delta"],
    keep: ["Butyrophilin", "Phosphoantigen"],
  },
  microfold: {},
  fdc: {},
  treg: { keep: ["FOXP3"] },
  "mast-cell": { keep: ["Histamine"] },
  eosinophil: {},
  peptide: {},
  mhc: {},
  "mhc-i": {},
  defensins: { keep: ["Antimicrobial peptides", "Paneth cells"] },
  cytokines: { keep: ["TNF"] },
  chemokines: { keep: ["CXCL8"], sentences: 2 },
  interferons: { hide: ["interferon alpha or beta"] },
  antibody: { keep: ["Neutralisation"] },
  igm: { keep: ["Pentamer"] },
  igd: {},
  igg: {},
  iga: {},
  ige: {},
  "il-33": {},
  "secretory-component": {},
  cd55: {},
  cd59: {},
  bcr: { sentences: 1 },
  tcr: {},
  pigr: { keep: ["Transcytosis"] },
  "fc-receptor": { sentences: 2 },
  marrow: { hide: ["marrow"] },
  thymus: {},
  node: { keep: ["Paracortex"] },
  spleen: { keep: ["White pulp", "Red pulp"] },
  "germinal-centre": {},
  "light-zone": {},
  "dark-zone": {},
};

const conventional = ["tcell", "th1", "th2", "th17", "tfh", "treg"];
const tcells = new Set([
  ...conventional,
  "alpha-beta",
  "cd8",
  "double-positive",
  "gamma-delta",
  "inkt",
  "mait",
  "memory-t",
]);
const presenting = [
  "dendritic",
  "cdc1",
  "cdc2",
  "pdc",
  "langerhans",
  "macrophage",
  "monocyte",
  "bcell",
];
const classes = ["igm", "igd", "igg", "iga", "ige", "dimeric-iga"];

// Never offer both members of a pair. One contains the other, or a reader
// could defend either from the clue. The first group in each row is compared
// with every topic in the second.
const pairs: readonly (readonly [readonly string[], readonly string[]])[] = [
  // Parent and child
  [
    ["alpha-beta", "memory-t"],
    [...conventional, "cd8", "double-positive", "memory-t"],
  ],
  [["tcell"], [...conventional, "cd8", "double-positive"]],
  [["alpha-beta"], ["mait", "inkt", "gamma-delta"]],
  [
    ["bcell", "memory-b", "plasma"],
    ["bcell", "memory-b", "plasma"],
  ],
  [["dendritic"], ["cdc1", "cdc2", "pdc", "langerhans", "fdc"]],
  [
    ["antibody", "secretory-component"],
    [...classes, "secretory-component"],
  ],
  [["iga"], ["dimeric-iga"]],
  [["cytokines"], ["chemokines", "interferons", "il-33"]],
  [
    ["peptide", "antigen", "tumour-antigen"],
    ["peptide", "antigen", "tumour-antigen", "defensins", "c5a", "mhc-i"],
  ],
  [["germinal-centre"], ["light-zone", "dark-zone"]],
  // Shared work
  [presenting, presenting],
  [
    ["macrophage", "monocyte", "neutrophil"],
    ["macrophage", "monocyte", "neutrophil", "eosinophil", "mast-cell"],
  ],
  [["fdc"], [...presenting, "tfh", "microfold"]],
  [["microfold"], presenting],
  [
    ["nk", "cd8", "ilc1", "th1"],
    ["nk", "cd8", "ilc1", "th1", "inkt", "gamma-delta", "mait"],
  ],
  [["nk"], ["ilc2", "ilc3"]],
  [["ilc1"], ["ilc3", "tcell", "memory-t"]],
  [
    ["ilc3", "th17"],
    ["ilc3", "th17", "gamma-delta", "mait", "inkt", "nk"],
  ],
  [["tfh"], ["th1", "th2", "th17"]],
  [["th1"], ["th17"]],
  [
    ["th2", "ilc2", "basophil", "mast-cell", "eosinophil"],
    ["th2", "ilc2", "basophil", "mast-cell", "eosinophil", "inkt", "tfh"],
  ],
  [
    ["inkt", "mait"],
    ["gamma-delta", "memory-t", "tcell"],
  ],
  [["mhc"], ["mhc-i"]],
  [
    ["chemokines", "interferons", "il-33", "c5a"],
    ["chemokines", "interferons", "il-33", "c5a", "defensins", "cytokines"],
  ],
  [["antibody"], ["defensins"]],
  [["igg"], ["igm", "iga", "ige"]],
  [["igm"], ["dimeric-iga"]],
  [["pigr"], ["fc-receptor"]],
  [["node"], ["spleen"]],
];

export const confusable: ReadonlySet<string> = new Set(
  pairs.flatMap(([left, right]) =>
    left.flatMap((a) =>
      right.flatMap((b) => (a === b ? [] : [a + " " + b, b + " " + a])),
    ),
  ),
);

const blank = "\u25a2";

// Match hyphen, dash and spacing variants, and a plural of the whole name.
function pattern(label: string) {
  const stem = /[^su]s$/.test(label) ? label.slice(0, -1) : label;
  const name = stem
    .split(/[-\u2010-\u2015\s]+/)
    .map((word) => word.replace(/[$()*+.?[\\\]^{|}]/g, "\\$&"))
    .join("[-\\u2010-\\u2015\\s]+")
    .replace(/['’]/g, "['’]");
  return new RegExp(
    `(?<![\\p{L}\\p{N}])(?:(?:an?|the|this|these)\\s+)?${name}(?:e?s)?(?![\\p{L}\\p{N}])`,
    "giu",
  );
}

// Returns the visible text around each hidden name.
export function maskClue(text: string, labels: readonly string[]): string[] {
  let clue = text;
  // Hide the longest name first so that no part of it is left behind.
  for (const label of [...labels].sort((a, b) => b.length - a.length))
    clue = clue.replace(pattern(label), blank);
  // A name followed by its abbreviation or synonym needs only one gap.
  clue = clue.replace(
    /▢(?:\s*\(▢\)|,? (?:or|also called) (?:an? |the )?▢,?(?= )|,? (?:or|also called) ▢)/gu,
    blank,
  );
  return clue.split(blank);
}

function sentences(text: string) {
  return text.split(/(?<=[.?!])\s+/);
}

export function clueFor(id: string, entry: Entry): string[] {
  const { hide = [], keep = [], sentences: first } = deck[id] ?? {};
  const text = sentences(entry.description).slice(0, first).join(" ");
  return maskClue(text, [
    entry.title,
    ...hide,
    ...entry.aliases.filter((alias) => !keep.includes(alias)),
  ]);
}

function random(seed: string) {
  let state = 2166136261;
  for (const char of seed)
    state = Math.imul(state ^ char.codePointAt(0)!, 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The server and the browser build the same card from the same seed.
export function shuffle<T>(items: readonly T[], seed: string): T[] {
  const next = random(seed);
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

// Plain words with a space at each end, to compare without a pattern per name.
function words(text: string) {
  return ` ${text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(" ")} `;
}

// Prefer neighbours from the same journey and other T cells for a T cell. A
// reader learns more from comparing relatives than from ruling out a stranger.
export function optionsFor(
  id: string,
  catalog: Catalog,
  near: readonly string[],
  seed: string,
): string[] {
  const { kind } = catalog[id]!;
  const visible = words(clueFor(id, catalog[id]!).join(" "));
  const cost = (other: string) =>
    (near.includes(other) || (tcells.has(id) && tcells.has(other)) ? 0 : 1) +
    // A topic named in the clue is no choice at all.
    ([catalog[other]!.title, ...catalog[other]!.aliases].some((label) => {
      const name = words(label).trimEnd();
      return ["", "s", "es"].some((end) => visible.includes(name + end + " "));
    })
      ? 2
      : 0);
  const others = Object.keys(catalog).filter(
    (other) =>
      other !== id &&
      catalog[other]!.kind === kind &&
      !confusable.has(id + " " + other),
  );
  const chosen = shuffle(others, seed + id)
    .map((other) => ({ other, cost: cost(other) }))
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 2)
    .map(({ other }) => other);
  return shuffle([id, ...chosen], seed + id + "order");
}

export const decks = [
  { id: "all", title: "Everything", section: null },
  { id: "foundations", title: "Foundations", section: "Foundations" },
  { id: "innate", title: "Innate defence", section: "Innate defence" },
  { id: "adaptive", title: "Adaptive immunity", section: "Adaptive immunity" },
  {
    id: "together",
    title: "Cells working together",
    section: "Cells working together",
  },
  {
    id: "regulation",
    title: "Regulation and disease",
    section: "Regulation and disease",
  },
] as const;
export type Deck = (typeof decks)[number];

export function readDeck(params: URLSearchParams): Deck | undefined {
  return decks.find(({ id }) => id === params.get("deck"));
}

// These sections are mostly about processes and places. Their rounds borrow
// characters that appear in the same lessons.
export const guests: Readonly<Record<string, readonly string[]>> = {
  Foundations: [
    "bcell",
    "tcell",
    "bcr",
    "tcr",
    "double-positive",
    "memory-t",
    "antibody",
    "neutrophil",
  ],
  "Regulation and disease": [
    "basophil",
    "ige",
    "neutrophil",
    "macrophage",
    "cd8",
    "dendritic",
    "nk",
    "marrow",
  ],
};

// A section covers its lessons, the illustrated lesson and any guests.
function sectionTopics(section: string, journeys: readonly Journey[]) {
  return new Set([
    ...journeys
      .filter((journey) => journey.section === section)
      .flatMap((journey) => journey.topics),
    ...(section === "Adaptive immunity" ? illustrated : []),
    ...(guests[section] ?? []),
  ]);
}

export function deckCards(
  section: string | null,
  journeys: readonly Journey[],
): string[] {
  if (section === null) return Object.keys(deck);
  const topics = sectionTopics(section, journeys);
  return Object.keys(deck).filter((id) => topics.has(id));
}

// Every round ends with a guess, so fall back to the whole set.
export function guessesFor<T extends { topic: string }>(
  section: string | null,
  journeys: readonly Journey[],
  predictions: readonly T[],
): readonly T[] {
  if (section === null) return predictions;
  const topics = sectionTopics(section, journeys);
  // The illustrated lesson also visits a place, which has no card of its own.
  if (topics.has("bcell")) topics.add("location");
  const matching = predictions.filter(({ topic }) => topics.has(topic));
  return matching.length ? matching : predictions;
}

export function neighbours(id: string, journeys: readonly Journey[]) {
  return [
    ...journeys.map(({ topics }) => topics),
    // The illustrated lesson is written separately from the other journeys.
    illustrated,
  ]
    .filter((topics) => topics.includes(id))
    .flat();
}

type Turn = { id: string; returning: boolean };
type Round = {
  turns: Turn[];
  at: number;
  missed: string[];
  streak: number;
};

// Deal through the whole deck before repeating a card.
export function deal(
  cards: readonly string[],
  seed: string,
  number: number,
): Round {
  const order = shuffle(cards, seed);
  const length = Math.min(roundLength, order.length);
  return {
    turns: Array.from({ length }, (_, i) => ({
      id: order[(number * length + i) % order.length]!,
      returning: false,
    })),
    at: 0,
    missed: [],
    streak: 0,
  };
}

// A missed card comes back once, after the new cards.
export function miss(round: Round): Round {
  const turn = round.turns[round.at];
  if (!turn || turn.returning || round.missed.includes(turn.id)) return round;
  return {
    ...round,
    streak: 0,
    missed: [...round.missed, turn.id],
    turns: [...round.turns, { id: turn.id, returning: true }],
  };
}

export function nameCard(round: Round, firstTry: boolean): Round {
  return firstTry ? { ...round, streak: round.streak + 1 } : round;
}

export function advance(round: Round): Round {
  return { ...round, at: round.at + 1 };
}

// The cards that needed another look come first.
export function collection({ turns, missed }: Round): string[] {
  return [...new Set([...missed, ...turns.map(({ id }) => id)])];
}

// Keep the capital in names such as IgG, Th1 and Langerhans.
function lower(title: string) {
  return /^(?!Langerhans)\p{Lu}\p{Ll}{2,}(?![\p{L}\d])/u.test(title)
    ? title[0]!.toLowerCase() + title.slice(1)
    : title;
}

// The sentences that say most about a topic, when the first one doesn't.
const telling: Readonly<Record<string, readonly [number, number]>> = {
  ilc3: [1, 2],
  ilc1: [1, 2],
  mait: [1, 3],
  "memory-t": [0, 2],
  "double-positive": [1, 2],
  "dark-zone": [0, 2],
  "secretory-component": [2, 3],
  c5a: [1, 2],
  cd59: [1, 2],
};
const plural = new Set(["cytokines", "chemokines", "defensins", "interferons"]);
const counted = new Set(["peptide", "antigen", "tumour-antigen"]);

function subject(id: string, kind: string) {
  if (plural.has(id)) return "Those are ";
  if (counted.has(id)) return "That’s a ";
  if (id === "antibody") return "That’s an ";
  return kind === "Molecule" && id !== "secretory-component"
    ? "That’s "
    : "That’s the ";
}

// A short, literal answer to "so what is the one I picked?"
export function introduce(id: string, { title, kind, description }: Entry) {
  const text = sentences(description)
    .slice(...(telling[id] ?? [0, 1]))
    .join(" ")
    .replace(/^For example, (.)/, (_, first: string) => first.toUpperCase());
  return subject(id, kind) + lower(title) + ": " + text;
}
