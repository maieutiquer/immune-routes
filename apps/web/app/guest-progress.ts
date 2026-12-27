import {
  applyProgress,
  type ProgressChange,
  readProgress,
  startProgress,
} from "./progress.ts";

export const key = "immune-routes:guest-progress";

// Something is saved but this version cannot read it. A newer version may have
// written it before a rollback, so only the reader can decide to erase it.
export class UnreadableProgress extends Error {
  raw: string;
  constructor(raw: string) {
    super("Unreadable saved progress");
    this.raw = raw;
  }
}

function parse(raw: string | null) {
  try {
    const saved = readProgress(raw);
    // The controls treat a blank generation as no progress at all.
    if (saved?.generation !== "") return saved;
  } catch {
    // Report every unreadable value below in the same way.
  }
  throw new UnreadableProgress(raw ?? "");
}

export type Operation =
  | { action: "enable" }
  | { action: "clear"; generation: string }
  // Guests only. Names the exact value the reader agreed to erase.
  | { action: "erase"; raw: string }
  | { change: ProgressChange; generation: string };

export function deviceProgress(operation?: Operation) {
  const raw = localStorage.getItem(key);
  const erase =
    operation && "action" in operation && operation.action === "erase";
  if (erase && raw === operation.raw) {
    localStorage.removeItem(key);
    return null;
  }
  const current = parse(raw);
  // Another tab replaced the unreadable value before this erase arrived.
  if (!operation || erase) return current;
  if ("change" in operation || operation.action === "clear") {
    if (!current || current.generation !== operation.generation) return current;
    if ("change" in operation) {
      const next = applyProgress(current, operation.change);
      if (next !== current) localStorage.setItem(key, JSON.stringify(next));
      return next;
    }
    localStorage.removeItem(key);
    return null;
  }
  if (current) return current;
  const next = startProgress();
  localStorage.setItem(key, JSON.stringify(next));
  return next;
}
