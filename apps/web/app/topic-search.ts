import type { Entry } from "@repo/knowledge-base";
import { normalizeLabel } from "@repo/knowledge-base/model";

type Reading = { title: string; topics: readonly string[] };

const plain = (value: string) =>
  normalizeLabel(value.normalize("NFD").replace(/\p{M}/gu, ""));
// “PD1” and “PD-1” name the same molecule.
const compact = (value: string) => plain(value).replaceAll(" ", "");
// Readers look for “B cells” and the catalog names one.
const singular = (value: string) => value.replace(/(?<=[a-z]{3})s$/, "");

function rank(
  id: string,
  entry: Entry,
  query: string,
  studies: readonly Reading[],
) {
  const labels = [entry.title, ...entry.aliases].map(plain);
  const joined = query.replaceAll(" ", "");
  if (labels.some((s) => singular(s) === query || compact(s) === joined))
    return 0;
  if (labels.some((s) => s.startsWith(query))) return 1;
  if (labels.some((s) => s.includes(" " + query))) return 2;
  if (labels.some((s) => s.includes(query)) || plain(entry.kind) === query)
    return 3;
  if (plain(entry.kind).includes(query)) return 4;
  if (
    studies.some(
      (study) =>
        study.topics.includes(id) && plain(study.title).includes(query),
    )
  )
    return 5;
  // A word from the explanation is a useful last resort, but only as a whole
  // word. Otherwise “ros” would find every microscope.
  const prose = plain(entry.description).replace(/[^\p{L}\p{N}]+/gu, " ");
  return query.length > 2 &&
    [query, query + "s"].some((word) => ` ${prose} `.includes(` ${word} `))
    ? 6
    : null;
}

// Keep the catalog order within each rank and for an empty search.
export function findTopics(
  catalog: Record<string, Entry>,
  studies: readonly Reading[],
  input: string,
) {
  const query = singular(plain(input));
  if (!query) return Object.keys(catalog);
  return Object.entries(catalog)
    .flatMap(([id, entry]) => {
      const score = rank(id, entry, query, studies);
      return score === null ? [] : [{ id, score }];
    })
    .sort((a, b) => a.score - b.score)
    .map(({ id }) => id);
}

export const topicGroups = [
  "All",
  "Cells",
  "Molecules",
  "Places",
  "Processes",
] as const;
export type TopicGroup = (typeof topicGroups)[number];

const kinds: Record<string, TopicGroup> = {
  Cell: "Cells",
  Community: "Cells",
  Molecule: "Molecules",
  Receptor: "Molecules",
  Complex: "Molecules",
  Structure: "Molecules",
  Organ: "Places",
  Tissue: "Places",
  Location: "Places",
};

export function inGroup(entry: Entry, group: TopicGroup) {
  return group === "All" || (kinds[entry.kind] ?? "Processes") === group;
}
