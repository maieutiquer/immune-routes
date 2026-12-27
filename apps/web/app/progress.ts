import { isRecord } from "./account-data.ts";
import { catalogVersion } from "./catalog-version.ts";

export { catalogVersion };

type Checkpoint = { step: number; topic?: string; finished: boolean };
export type Progress = {
  baseline: number;
  seen: Record<string, number>;
  journeys: Record<string, Checkpoint>;
  latest?: string;
};

// A new generation on every opt-in prevents a delayed visit from recreating
// deleted history, even if another device has already enabled saving again.
export type SavedProgress = Progress & { generation: string };

export type ProgressChange = {
  // At most a journey and its diagram or quiz can open with a topic.
  opened?: Record<string, number>;
  topic?: string | undefined;
  revision?: number | undefined;
  journey?: string | undefined;
  step?: number | undefined;
  finish?: boolean | undefined;
};

export function startProgress(): SavedProgress {
  return {
    generation: crypto.randomUUID(),
    baseline: catalogVersion,
    seen: {},
    journeys: {},
  };
}

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function validId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-z][a-z0-9-]{0,80}$/.test(value) &&
    !Object.hasOwn(Object.prototype, value)
  );
}

export function isSavedProgress(value: unknown): value is SavedProgress {
  return (
    isRecord(value) &&
    typeof value.generation === "string" &&
    positive(value.baseline) &&
    isRecord(value.seen) &&
    Object.entries(value.seen).every(
      ([key, n]) => validId(key) && positive(n),
    ) &&
    isRecord(value.journeys) &&
    Object.entries(value.journeys).every(
      ([key, item]) =>
        validId(key) &&
        isRecord(item) &&
        positive(item.step) &&
        (item.topic === undefined || validId(item.topic)) &&
        typeof item.finished === "boolean",
    ) &&
    (value.latest === undefined ||
      (validId(value.latest) && Object.hasOwn(value.journeys, value.latest)))
  );
}

// Infer only visits encoded in the older checkpoint format. Every ordinary
// study step stored a topic except the quiz. The original linked lesson used
// numbered steps instead, with its question at step five. Carry these visits
// forward on the next save, even when the reader moves to an earlier step.
export function readProgress(raw: string | null) {
  if (raw === null) return null;
  const data: unknown = JSON.parse(raw);
  if (!isSavedProgress(data)) throw new Error("Invalid saved progress");
  for (const [id, checkpoint] of Object.entries(data.journeys)) {
    data.seen["journey-" + id] ??= 1;
    const atQuiz = id === "linked" ? checkpoint.step === 5 : !checkpoint.topic;
    if (atQuiz || checkpoint.finished) data.seen["quiz-" + id] ??= 1;
  }
  return data;
}

// Updates carry one reading action. The server checks its IDs against the
// current catalog before applying it to the latest state for this account.
export function isProgressChange(value: unknown): value is ProgressChange {
  return (
    isRecord(value) &&
    Object.keys(value).every((key) =>
      ["topic", "revision", "journey", "step", "finish", "opened"].includes(
        key,
      ),
    ) &&
    (value.topic !== undefined ||
      value.journey !== undefined ||
      value.opened !== undefined) &&
    (value.opened === undefined ||
      (isRecord(value.opened) &&
        Object.keys(value.opened).length > 0 &&
        Object.keys(value.opened).length <= 2 &&
        Object.entries(value.opened).every(
          ([id, version]) =>
            validId(id) && positive(version) && version <= catalogVersion,
        ))) &&
    (value.topic === undefined
      ? value.revision === undefined
      : validId(value.topic) &&
        (value.revision === undefined ||
          (positive(value.revision) && value.revision <= catalogVersion))) &&
    (value.journey === undefined
      ? value.step === undefined && value.finish === undefined
      : validId(value.journey) &&
        positive(value.step) &&
        (value.finish === undefined || typeof value.finish === "boolean"))
  );
}

export function applyProgress(
  current: SavedProgress,
  change: ProgressChange,
): SavedProgress {
  const { journey, step, topic, revision = 1, finish } = change;
  let next = current;
  if (topic && (current.seen[topic] ?? 0) < revision)
    next = { ...next, seen: { ...next.seen, [topic]: revision } };
  for (const [id, version] of Object.entries(change.opened ?? {})) {
    if ((current.seen[id] ?? 0) < version)
      next = { ...next, seen: { ...next.seen, [id]: version } };
  }
  if (journey && step) {
    const previous = current.journeys[journey];
    const finished = previous?.finished || finish === true;
    if (
      previous?.step !== step ||
      previous.topic !== topic ||
      previous.finished !== finished ||
      current.latest !== journey
    )
      next = {
        ...next,
        latest: journey,
        journeys: {
          ...current.journeys,
          [journey]: { step, ...(topic && { topic }), finished },
        },
      };
  }
  return next;
}
