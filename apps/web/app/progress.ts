import { isRecord } from "./account-data.ts";
import { catalogVersion } from "./catalog-version.ts";
import { steps } from "./journey.ts";

export { catalogVersion };

type Checkpoint = { step: number; topic?: string; finished: boolean };
export type Progress = {
  baseline: number;
  seen: Record<string, number>;
  journeys: Record<string, Checkpoint>;
  latest?: string;
};

// The number of a step changes when a journey is edited. A study saves the
// topic of a step and nothing for its quiz. Linked recognition has no topics,
// so it saves the speaker of a step in the same field, or "quiz".
export const linkedPlaces: readonly string[] = steps.map(
  ({ speaker }) => speaker ?? "quiz",
);

// Earlier versions saved Linked recognition as a number in this order. Never
// change it, even when the lesson changes.
const numberedPlaces = ["antigen", "bcell", "peptide", "mhc", "quiz"];

export function savedPlace(journey: string, { step, topic }: Checkpoint) {
  return topic ?? (journey === "linked" ? numberedPlaces[step - 1] : "quiz");
}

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

// Infer only visits encoded in the older checkpoint format. Carry them forward
// on the next save, even when the reader moves to an earlier step.
export function readProgress(raw: string | null) {
  if (raw === null) return null;
  const data: unknown = JSON.parse(raw);
  if (!isSavedProgress(data)) throw new Error("Invalid saved progress");
  for (const [id, checkpoint] of Object.entries(data.journeys)) {
    data.seen["journey-" + id] ??= 1;
    if (savedPlace(id, checkpoint) === "quiz" || checkpoint.finished)
      data.seen["quiz-" + id] ??= 1;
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

// A topic wins over a quiz in the same change.
export function opensQuiz({ journey, topic, opened }: ProgressChange) {
  return !!journey && !topic && !!opened?.["quiz-" + journey];
}

export function applyProgress(
  current: SavedProgress,
  change: ProgressChange,
  places = linkedPlaces,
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
    let place = topic;
    if (journey === "linked") {
      // An open page can still count the steps of an earlier lesson. Save the
      // quiz only if the page names it, never because of the number.
      const last = places.length - 1;
      place =
        finish || opensQuiz(change) ? "quiz" : places[Math.min(step, last) - 1];
    }
    const finished = previous?.finished || finish === true;
    if (
      previous?.step !== step ||
      previous.topic !== place ||
      previous.finished !== finished ||
      current.latest !== journey
    )
      next = {
        ...next,
        latest: journey,
        journeys: {
          ...current.journeys,
          [journey]: { step, ...(place && { topic: place }), finished },
        },
      };
  }
  return next;
}

// Where a quiz answer was sent from. `loading` means saved progress had not
// arrived yet. `epoch` counts the times saving has since started or ended,
// here or on another device.
export type Attempt = {
  owner: string | null;
  loading: boolean;
  generation: string | undefined;
  epoch: number;
};

// A late reply may finish a journey only for the reader and history that sent
// it. Wait while the page rechecks who is reading.
export function attemptFits(sent: Attempt, now: Attempt) {
  if (sent.owner === null || sent.epoch !== now.epoch) return "drop";
  if (now.owner === null) return "wait";
  if (sent.owner !== now.owner) return "drop";
  // Join the visits queued behind the same read, in the order they happened.
  if (now.loading) return sent.loading ? "keep" : "wait";
  return sent.loading || sent.generation === now.generation ? "keep" : "drop";
}
