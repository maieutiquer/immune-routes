import { editions } from "./catalog-version.ts";
import { steps } from "./journey.ts";
import type { Progress } from "./progress.ts";

export type ReadingList = {
  id: string;
  title: string;
  topics: readonly string[];
};
type Revision = { introduced: number; revised: number; note?: string };

// A note describes only the edition it was written for.
const notes: Record<string, string> = {
  "bcell:2": "Covers B cells beyond a single lesson",
  "tcell:2": "Covers partners other than B cells",
  "antigen:2": "Explains the word antigen",
  "bcr:2": "Describes the receptor as a surface antibody",
  "peptide:2": "Covers peptides on MHC I and MHC II",
  "mhc:2": "Names other cells that display MHC II",
  "tcr:2": "Includes targets that aren’t peptides",
  "capture:2": "Includes protein held on another cell",
  "processing:2": "Covers cells other than B cells",
  "recognition:2": "Covers T cells in general",
  "priming:2": "Describes priming in general",
  "ilc1:2": "Corrects the name and the signals involved",
  "neutrophil:2": "Adds the link with pus",
  "acute-phase:2": "Adds the link with fever",
};

export const revisions: Readonly<Record<string, Revision>> = Object.fromEntries(
  editions.map(([id, introduced, revised]) => {
    const note = notes[id + ":" + revised];
    return [id, { introduced, revised, ...(note && { note }) }];
  }),
);

export function discovery(
  id: string,
  progress: Progress | null,
  change = revisions[id],
) {
  if (!progress) return;
  // Older saves only had journey checkpoints and explicit finishes.
  const seen =
    progress.seen[id] ??
    ((id.startsWith("journey-") && progress.journeys[id.slice(8)]) ||
    (id.startsWith("quiz-") && progress.journeys[id.slice(5)]?.finished)
      ? 1
      : undefined);
  if (!seen)
    return change && change.introduced > progress.baseline
      ? "New"
      : "Unvisited";
  return change && change.revised > seen ? "Updated" : "Visited";
}

export function checkpoint(data: Progress | null, study?: ReadingList) {
  const id = study?.id ?? "linked";
  const saved = data?.journeys[id];
  if (!saved) return;
  const count = study ? study.topics.length + 1 : steps.length;
  const index = saved.topic && study ? study.topics.indexOf(saved.topic) : -1;
  const step = index >= 0 ? index + 1 : Math.min(count, saved.step);
  return { step, count, finished: saved.finished };
}

export function continueReading(
  data: Progress | null,
  studies: readonly ReadingList[],
) {
  if (!data?.latest) return;
  const study = studies.find((item) => item.id === data.latest);
  if (!study && data.latest !== "linked") return;
  const saved = checkpoint(data, study);
  if (!saved || saved.finished) return;
  return { study, ...saved, title: study?.title ?? "Linked recognition" };
}
