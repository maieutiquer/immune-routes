import type { Visual } from "./explore.ts";
import { revisions } from "./learning.ts";
import type { ProgressChange } from "./progress.ts";

export function diagramItem(visual: Visual) {
  if (visual.kind === "site") return "site-" + visual.place.id;
  if (visual.kind === "mechanism") return "mechanism-" + visual.mechanism.id;
  return undefined;
}

// A direct link can open several items together. Keep the visit independent
// of the checkpoint, which only moves on an explicit journey action.
export function readingVisit(
  topic?: string,
  journey?: string,
  item?: string,
): ProgressChange {
  const change: ProgressChange = {};
  if (topic) {
    change.topic = topic;
    change.revision = revisions[topic]?.revised ?? 1;
  }
  const opened: Record<string, number> = {};
  if (journey) {
    const id = "journey-" + journey;
    opened[id] = revisions[id]?.revised ?? 1;
  }
  if (item) opened[item] = revisions[item]?.revised ?? 1;
  if (journey || item) change.opened = opened;
  return change;
}
