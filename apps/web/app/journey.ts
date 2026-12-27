import type { StudyRoute } from "@repo/knowledge-base";
import type { Prediction } from "@repo/knowledge-base/predictions";
import { sites } from "@repo/knowledge-base/sites";

export type Study = Omit<StudyRoute, "quiz"> & {
  section: string;
  quiz: Pick<StudyRoute["quiz"], "prompt" | "options">;
};

export type View = "network" | "anatomy" | "mechanism";
export type AtlasState = {
  journey?: string | undefined;
  map?: "all" | "focus" | undefined;
  site?: string | undefined;
  view: View;
  step: number;
  topic: string;
  evidence: boolean;
  scene: number;
};

export const linkedIntro =
  "What do a B cell and a helper T cell each recognise? Follow one protein to find out.";

export const steps = [
  {
    title: "Meet the players",
    speaker: "antigen",
    view: "network",
    items: ["bcell", "tcell", "antigen"],
    concepts: ["comparison", "capture", "recognition"],
  },
  {
    title: "Capture the protein",
    speaker: "bcell",
    view: "mechanism",
    items: ["bcr", "antigen"],
    concepts: ["capture"],
  },
  {
    title: "Display a fragment",
    speaker: "peptide",
    view: "mechanism",
    items: ["peptide", "mhc"],
    concepts: ["processing"],
  },
  {
    title: "Recognise the pair",
    speaker: "mhc",
    view: "mechanism",
    items: ["tcr", "priming", "location"],
    concepts: ["recognition", "comparison"],
  },
  {
    title: "Check your understanding",
    speaker: null,
    view: "network",
    items: [],
    concepts: ["comparison"],
  },
] as const;

// Incoming links are normalized by readState. Reject invalid internal navigation.
export function journeyStep(number: number) {
  const step = steps[number - 1];
  if (!step) throw new RangeError("Unknown journey step");
  return step;
}

export function readState(
  params: URLSearchParams,
  catalog: object,
  studies: Study[] = [],
): AtlasState {
  const journey = params.get("journey");
  const study = studies.find((item) => item.id === journey);
  const count = study ? study.topics.length + 1 : steps.length;
  const num = Number(params.get("step"));
  const step = Number.isInteger(num) && num >= 1 && num <= count ? num : 1;
  const requested = params.get("view");
  const view =
    requested === "network" ||
    requested === "mechanism" ||
    requested === "anatomy"
      ? requested
      : study
        ? "network"
        : journeyStep(step).view;
  const scene = Number(params.get("scene"));
  const input = params.get("topic") || "";
  const topic = Object.hasOwn(catalog, input) ? input : "";
  const focus = topic || study?.topics[step - 1];
  const map = params.get("map");
  const site = params.get("site");
  return {
    ...(study && { journey: study.id }),
    step,
    scene: [2, 3, 4].includes(scene) ? scene : defaultScene(step),
    view,
    topic,
    ...(map === "all" && view === "network"
      ? { map }
      : map === "focus" && focus
        ? { map }
        : {}),
    ...(site &&
      focus &&
      sites.some((s) => s.id === site && s.topics.includes(focus)) &&
      map !== "all" && { site }),
    evidence: params.get("evidence") === "1",
  };
}

export function defaultScene(step: number) {
  return step === 2 || step === 3 ? step : 4;
}

export function linkState(state: AtlasState) {
  const params = new URLSearchParams();
  if (state.journey) params.set("journey", state.journey);
  if (state.step !== 1) params.set("step", String(state.step));
  if (state.view !== (state.journey ? "network" : journeyStep(state.step).view))
    params.set("view", state.view);
  if (state.scene !== defaultScene(state.step))
    params.set("scene", String(state.scene));
  if (state.topic) params.set("topic", state.topic);
  if (state.map) params.set("map", state.map);
  if (state.site) params.set("site", state.site);
  if (state.evidence) params.set("evidence", "1");
  return params;
}

export const linkedPrompt = "What does each cell recognise?";
export const answers = [
  "Both cells bind the same patch on the protein while it is still in one piece.",
  "The B cell binds the folded protein. The T cell needs a peptide on MHC II.",
  "The helper T cell binds a loose peptide that the B cell has let go.",
] as const;

// The quiz as the reader sees it. The page submits this with an answer, so the
// server never grades a choice from a release with other wording or order.
export function quizText(quiz: { prompt: string; options: readonly string[] }) {
  return [quiz.prompt, ...quiz.options].join(" | ");
}

// A question before the drawing that answers it. The reveal repeats a cited
// explanation from the next step and never decides whether a reader can go on.
export const predictions: Partial<Record<number, Prediction>> = {
  2: {
    id: "linked-processing",
    topic: "processing",
    prompt:
      "The helper T cell can’t read a whole folded protein. What does the B cell do about it?",
    options: [
      "Cuts it into short pieces to display",
      "Unfolds it and hands the whole thing over",
      "Asks the T cell to come inside and look",
    ],
    answer: 0,
    reveal:
      "It breaks the protein into short peptides, then displays one on MHC II at its surface.",
    claims: ["C-004"],
  },
  3: {
    id: "linked-recognition",
    topic: "recognition",
    prompt: "Would a loose peptide be enough for the helper T cell?",
    options: [
      "Yes, the peptide is all it needs",
      "No, MHC II has to be holding it",
      "Only if the peptide folds up again",
    ],
    answer: 1,
    reveal:
      "Its receptor recognises the peptide and the MHC II molecule holding it, together.",
    claims: ["C-005"],
  },
};
