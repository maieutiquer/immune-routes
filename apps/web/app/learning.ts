import { steps } from "./journey.ts";
import type { Progress } from "./progress.ts";

export type ReadingList = {
  id: string;
  title: string;
  topics: readonly string[];
};
type Revision = { introduced: number; revised: number; note: string };

function revised(note: string): Revision {
  return { introduced: 1, revised: 2, note };
}

// Version one is the existing catalog. Only editorial changes increment the
// catalog version. Keep older introduction numbers when revising an item.
export const revisions: Readonly<Record<string, Revision>> = {
  bcell: revised("Covers B cells beyond a single lesson"),
  tcell: revised("Covers partners other than B cells"),
  antigen: revised("Explains the word antigen"),
  bcr: revised("Describes the receptor as a surface antibody"),
  peptide: revised("Covers peptides on MHC I and MHC II"),
  mhc: revised("Names other cells that display MHC II"),
  tcr: revised("Includes targets that aren’t peptides"),
  capture: revised("Includes protein held on another cell"),
  processing: revised("Covers cells other than B cells"),
  recognition: revised("Covers T cells in general"),
  priming: revised("Describes priming in general"),
  ilc1: revised("Corrects the name and the signals involved"),
  neutrophil: revised("Adds the link with pus"),
  "acute-phase": revised("Adds the link with fever"),
};

export function discovery(
  id: string,
  progress: Progress | null,
  change = revisions[id],
) {
  if (!progress) return;
  const seen = progress.seen[id];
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
