import { entries, studies } from "@repo/knowledge-base";
import { mechanismFor } from "@repo/knowledge-base/mechanisms";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronRight,
  CircleHelp,
  Compass,
  CornerUpLeft,
  Dices,
  Info,
  Library,
  List,
  MapPin,
  Menu,
  Microscope,
  Route as RouteIcon,
  Search,
  Share2,
  Sparkles,
  Trophy,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import { useAccount } from "../Account";
import { isRecord } from "../account-data.ts";
import { AtlasLine, BookIcon } from "../AtlasBook";
import { Directory } from "../AtlasMap";
import { Canvas } from "../Canvas";
import { AtlasAside, Cast } from "../Cast";
import { relatedTopics, requiredItem } from "../catalog";
import { allClaims } from "../claims";
import { Dialog, SearchStatus, Share, SkipLink, Topics } from "../Controls";
import { DiagramDialog, type Sheet, Sources } from "../DiagramDialog";
import {
  journeyPath,
  learningResource,
  pageMeta,
  publicOrigin,
} from "../discovery";
import { DrawingBoundary } from "../DrawingBoundary";
import { isLinked, visualFor } from "../explore";
import { features } from "../features.server";
import { layout } from "../graph-layout.server";
import {
  type AtlasState,
  defaultScene,
  journeyStep,
  linkedIntro,
  linkState,
  predictions,
  readState,
  steps,
  type Study,
} from "../journey";
import { checkpoint, discovery } from "../learning";
import { ContinueReading } from "../LearningStatus";
import { finishLines, mapLine, panelLines, searchAside } from "../margins";
import { NoticeLinks } from "../Notices";
import { hostedOrigin } from "../origin.server";
import { Predict } from "../Predict";
import { type Outcome, Quiz, quizForm } from "../Quiz";
import { gradeQuiz, readQuizAnswer } from "../quiz.server";
import { QuizStage } from "../QuizStage";
import { Recall } from "../Recall";
import { Example, StudyList, StudyMap } from "../Studies";
import {
  findTopics,
  inGroup,
  type TopicGroup,
  topicGroups,
} from "../topic-search";
import { useUsage } from "../Usage";
import { useClaims } from "../use-claims";
import { useStepSwipe } from "../use-step-swipe";
import { VisitLabel } from "../VisitMark";
import { diagramItem, readingVisit } from "../visits";
import type { Route } from "./+types/home";

export function meta({ loaderData, location }: Route.MetaArgs) {
  if (!loaderData) return [];
  const id = new URLSearchParams(location.search).get("journey");
  const study = loaderData.studies.find((item) => item.id === id);
  if (study)
    return pageMeta(
      journeyPath(study.id),
      study.title + " · Immune Routes",
      study.question +
        " Explore the evidence and test your understanding with a quiz.",
      learningResource(study.topics, loaderData.entries),
    );
  return [
    ...pageMeta(
      "/",
      "Immune Routes — Interactive immunology atlas",
      "Explore innate and adaptive immunity, from barrier defences to immune memory and disease. Follow guided journeys, check your understanding and inspect the evidence.",
      learningResource(
        [...new Set(steps.flatMap((step) => step.items))],
        loaderData.entries,
      ),
    ),
    ...(loaderData.verifyBing
      ? [{ name: "msvalidate.01", content: "7B5289C14F78632859C8F0DEDF694559" }]
      : []),
  ];
}

export function loader({ request }: Route.LoaderArgs) {
  return {
    verifyBing:
      process.env.APP_ENV === "production" &&
      new URL(request.url).host === new URL(publicOrigin).host,
    entries,
    // Send the sources only with a link that opens them.
    claims:
      new URL(request.url).searchParams.get("evidence") === "1"
        ? allClaims
        : null,
    layout,
    studies: studies.map(({ quiz, ...study }) => ({
      ...study,
      quiz: { prompt: quiz.prompt, options: quiz.options },
    })),
    features,
    accountsEnabled: Boolean(process.env.DATABASE_URL),
  };
}
// Atlas content is immutable within a build. Panning and navigating never need a refetch.
export function shouldRevalidate() {
  return false;
}

export async function action({ request }: Route.ActionArgs) {
  // React Router compares hosts. Require the exact HTTPS origin as well.
  const origin = hostedOrigin(process.env.APP_ENV);
  if (origin && request.headers.get("Origin") !== origin)
    throw new Response("Bad Request", { status: 400 });
  if (
    request.method !== "POST" ||
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
      "application/x-www-form-urlencoded"
  )
    return {
      correct: false,
      text: "Use the quiz form to submit an answer.",
    } as const;
  return gradeQuiz(await readQuizAnswer(request));
}

export async function clientAction({
  request,
  serverAction,
}: Route.ClientActionArgs) {
  try {
    return await serverAction();
  } catch (error) {
    if (request.signal.aborted) throw error;
    return {
      correct: null,
      text: "We couldn’t check your answer. Please try again.",
    };
  }
}

// Return to an earlier topic about halfway, once there is something to recall.
function recallStep(study: Study) {
  return Math.max(3, Math.ceil(study.topics.length / 2) + 1);
}

function Finish({
  line,
  solved,
  total,
  settings,
  children,
}: {
  line: string | undefined;
  solved: number;
  total: number;
  settings: ReactNode;
  children: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);
  const used = useRef(false);
  const offered = !!settings;
  // Turning on saving takes its own button away. Stay beside Finish journey.
  useEffect(() => {
    if (!offered && used.current && document.activeElement === document.body)
      card.current?.focus();
  }, [offered]);
  return (
    <div
      ref={card}
      tabIndex={-1}
      className="finish focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      onFocus={() => {
        used.current = true;
      }}
    >
      <p className="finish-count">
        <Trophy aria-hidden="true" />
        <span>
          <strong>{`${solved} of ${total}`}</strong> journeys solved this visit
        </span>
      </p>
      {line && (
        <p className="finish-line">
          <BookIcon /> <span>“{line}”</span>
        </p>
      )}
      {children}
      {settings}
    </div>
  );
}

const tips = [
  [
    RouteIcon,
    "Follow a journey",
    "Each one asks a question, answers it in a few steps and ends with a quiz. Wander off to any topic. Resume journey brings you back.",
  ],
  [
    Compass,
    "Switch the view",
    "Mechanism shows how something works. Anatomy shows an example place. Network shows what it connects to.",
  ],
  [
    Search,
    "Move the picture",
    "Pinch, use Ctrl with the mouse wheel or choose Zoom in. Then drag, or use Pan controls and the arrow keys. Fit view starts over.",
  ],
  [
    BookOpen,
    "Check the source",
    "View evidence opens the passage behind a topic. Select a labelled link on the network to see its own source.",
  ],
  [
    Info,
    "Read it as a sketch",
    "Colours, sizes, counts and timing are illustrative. Distance on the network means nothing. Loops show one example at a time.",
  ],
  [
    CircleHelp,
    "Use the keyboard",
    "Press Tab at the top of the page to jump to the step or the diagram. Pause or slow any loop. Reduced motion starts them all paused.",
  ],
] as const;

type Destination = "reading" | "atlas";

type Panel =
  | "account"
  | "steps"
  | "journeys"
  | "library"
  | "search"
  | "share"
  | "help"
  | "menu"
  | null;

const related: Record<string, string[]> = {
  bcell: ["bcr", "capture", "processing"],
  tcell: ["tcr", "recognition", "priming"],
  antigen: ["capture", "peptide"],
  recognition: ["tcr", "mhc", "comparison"],
  processing: ["peptide", "mhc", "recognition"],
  capture: ["bcr", "processing"],
  location: ["priming", "recognition"],
  comparison: ["capture", "recognition"],
  priming: ["location", "tcell"],
  bcr: ["capture", "antigen"],
  mhc: ["peptide", "recognition"],
  peptide: ["processing", "mhc"],
  tcr: ["tcell", "recognition"],
};
export default function Atlas({ loaderData }: Route.ComponentProps) {
  const { entries: catalog, studies: routes } = loaderData;
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const historyState: unknown = location.state;
  const state = readState(params, catalog, routes);
  const { step, view, topic } = state;
  const study = routes.find((route) => route.id === state.journey);
  const studyTopic = study?.topics[step - 1];
  const overview = topic
    ? routes.find((route) => route.topics.includes(topic))
    : study;
  const titles = study
    ? [
        ...study.topics.map((id) => requiredItem(catalog, id).title),
        "Check your understanding",
      ]
    : steps.map((item) => item.title);
  const last = step === titles.length;
  const current = study ? undefined : journeyStep(step);
  const [panel, setPanel] = useState<Panel>(() =>
    loaderData.accountsEnabled && params.has("error") && !state.evidence
      ? "account"
      : null,
  );
  const [scope, setScope] = useState<
    "All" | "Unvisited" | "Visited" | "New & updated"
  >("All");
  const [group, setGroup] = useState<TopicGroup>("All");
  const [filter, setFilter] = useState("");
  const [outcome, setOutcome] = useState<Outcome>({});
  // A short memory for this visit. Saved progress stays opt-in.
  const [solvedHere, setSolvedHere] = useState<readonly string[]>([]);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [scriptIndex, setScriptIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  // Dismissing a dialog can uncover a map node under the pointer while
  // navigation is pending. A preview belongs only to the view that set it.
  const [preview, setPreview] = useState<{ key: string; id: string } | null>(
    null,
  );
  if (preview && preview.key !== location.key) setPreview(null);
  const highlight = preview?.key === location.key ? preview.id : "";
  const hover = (id: string) =>
    setPreview(id ? { key: location.key, id } : null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const evidence = useClaims(
    loaderData.claims,
    state.evidence || sheet !== null,
  );
  const all = state.map === "all";
  const canvasExpanded = expanded;
  const body = useRef<HTMLDivElement>(null);
  const [announceHeading, setAnnounceHeading] = useState(true);
  const pendingFocus = useRef<{ query: string; id: Destination } | null>(null);
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target || target.query !== params.toString()) return;
    pendingFocus.current = null;
    document.getElementById(target.id)?.focus();
  }, [params, panel, sheet, expanded]);
  const { visit, setting, reportFailure } = useUsage(
    loaderData.features.analytics,
    panel === "account",
    last &&
      !topic &&
      !all &&
      sheet === null &&
      !canvasExpanded &&
      !panel &&
      !state.evidence,
  );
  const show = (next: Panel) => {
    setScope("All");
    setGroup("All");
    setFilter("");
    setPanel(next);
  };
  // Only keep the path followed in this tab. The public link still describes
  // a single view and its lesson return point, without personal history.
  const trail: string[] =
    isRecord(historyState) && Array.isArray(historyState.trail)
      ? historyState.trail
          .filter((item): item is string => typeof item === "string")
          .slice(-30)
      : [];
  const previous = trail.at(-1);
  const prior =
    previous !== undefined
      ? readState(new URLSearchParams(previous), catalog, routes)
      : undefined;
  // A direct hop can advance the lesson. Remember the outgoing node for
  // the return mark and animation without creating a detour or a public URL.
  const diagramFrom =
    isRecord(historyState) && typeof historyState.diagramFrom === "string"
      ? historyState.diagramFrom
      : undefined;
  const previousTopic = prior
    ? prior.topic || study?.topics[prior.step - 1]
    : diagramFrom;
  const change = (
    next: Partial<AtlasState>,
    {
      replace = false,
      destination = "reading",
      path,
      fromNode,
      stay = false,
    }: {
      replace?: boolean;
      destination?: Destination;
      path?: string[];
      fromNode?: string | undefined;
      stay?: boolean;
    } = {},
  ) => {
    show(null);
    setSheet(null);
    hover("");
    const target = linkState({ ...state, evidence: false, ...next });
    const query = target.toString();
    const navigating = query !== params.toString();
    // Keyboard selections can replace their own button. Follow them to
    // the requested content. Diagram actors and persistent controls
    // manage their own focus, as do the evidence dialogs.
    const active = document.querySelector(":focus-visible");
    const follow =
      !next.evidence &&
      !state.evidence &&
      !!active &&
      !active.closest(".diagram, .switch, .study-grid");
    // A heading that receives focus is already announced by the reader.
    setAnnounceHeading(!(follow && destination === "reading"));
    pendingFocus.current = follow ? { query, id: destination } : null;
    if (follow && !navigating && !panel && sheet === null && !expanded) {
      pendingFocus.current = null;
      document.getElementById(destination)?.focus();
    }
    if (navigating)
      setParams(target, {
        preventScrollReset: true,
        replace,
        state: {
          openedEvidence: next.evidence,
          diagramFrom: fromNode,
          trail:
            path ??
            (next.step || next.map === "all"
              ? []
              : next.topic && next.topic !== focus && !all
                ? [
                    ...trail.slice(-29),
                    linkState({ ...state, evidence: false }).toString(),
                  ]
                : trail),
        },
      });
    if (
      !(follow && destination === "reading") &&
      !next.evidence &&
      !state.evidence &&
      (next.step || next.view || next.topic) &&
      // The picture and the text sit side by side on a wide screen. Moving the
      // page would shift a topic in the middle of its glide.
      !(stay && matchMedia("(min-width: 901px)").matches)
    )
      window.scrollTo(0, 0);
  };
  const {
    controls,
    progress,
    commentary: voice,
    commentaryError,
  } = useAccount({
    enabled: loaderData.accountsEnabled,
    commentaryAvailable: loaderData.features.commentary,
    callbackError: params.has("error"),
    open: panel === "account",
    show: () => show("account"),
    close: () => show(null),
    state,
    catalog,
    studies: routes,
    browseProgress: (section) => {
      if (section === "anatomy" || section === "mechanism") {
        show(null);
        setSheet(section);
      } else {
        show(section);
      }
    },
    resume: (saved) => {
      setExpanded(false);
      change({
        ...saved,
        journey: saved.journey,
        site: saved.site,
        map: saved.map,
      });
    },
  });
  const commentary = voice?.enabled ?? false;
  const { data: learning, visits, record, reader } = progress;
  const journeyId = study?.id ?? "linked";
  const focus = topic || studyTopic;
  const sceneTopic = focus || "";
  const quizzing = last && !topic && !all;
  const solved = quizzing && outcome.solved;
  // An open question has no picture to expand. Browser Back can arrive here
  // from an expanded detour.
  if (quizzing && !solved && expanded) setExpanded(false);
  const answerTopic = solved ? solved.topic : undefined;
  const solvedId = solved ? solved.journey : undefined;
  if (solvedId && !solvedHere.includes(solvedId))
    setSolvedHere([...solvedHere, solvedId]);
  // The answer arrives as a drawing as well as a sentence.
  const visual = answerTopic
    ? ({
        kind: "mechanism",
        mechanism: mechanismFor(answerTopic),
        focus: answerTopic,
      } as const)
    : visualFor(state, sceneTopic);
  // A shared page can mark a topic read but must never replace a checkpoint.
  // A cookie refresh, opt-in or another tab changing accounts must not
  // replay an already displayed topic into a different reader's history.
  const readingJourney = topic ? undefined : journeyId;
  // Quiz feedback can show a mechanism based on the answer. It is not a
  // separate visit. Record only that the question itself was opened.
  const item = quizzing ? "quiz-" + journeyId : diagramItem(visual);
  const observed = useRef<{
    key: string;
    reader: string;
    recorded: boolean;
  } | null>(null);
  const showingReading =
    !all && !canvasExpanded && !state.evidence && !panel && sheet === null;
  useEffect(() => {
    if (!reader) return;
    const key = [focus, readingJourney, item, step].join("/");
    if (!observed.current || observed.current.key !== key)
      observed.current = { key, reader, recorded: false };
    const visit = observed.current;
    if (!showingReading || visit.reader !== reader || visit.recorded) return;

    function visible() {
      if (document.hidden || visit.recorded) return;
      visit.recorded = true;
      record(readingVisit(focus, readingJourney, item));
    }
    visible();
    if (visit.recorded) return;
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [focus, readingJourney, item, step, reader, record, showingReading]);
  const finishJourney = () =>
    record({
      journey: journeyId,
      step,
      finish: true,
      ...readingVisit(undefined, journeyId, "quiz-" + journeyId),
    });
  // Return to the picture the reader left, wherever the detour ended.
  const departure = trail
    .map((entry) => readState(new URLSearchParams(entry), catalog, routes))
    .reverse()
    .find(
      (entry) =>
        !entry.topic &&
        entry.journey === state.journey &&
        entry.step === state.step,
    );
  const go = (
    n: number,
    route: Study | null | undefined = study,
    explicitStep: boolean | "diagram" = false,
  ) => {
    visit?.("journey_started");
    setExpanded(false);
    setDirection(route === study && n < step ? "back" : "forward");
    const next = route?.topics[n - 1];
    if (explicitStep || n !== step || route !== study || (!topic && !all)) {
      const journey = route?.id ?? "linked";
      const quiz = n === (route ? route.topics.length + 1 : steps.length);
      record({
        journey,
        step: n,
        ...readingVisit(next, journey, quiz ? "quiz-" + journey : undefined),
      });
    }
    const keepSite =
      explicitStep &&
      visual.kind === "site" &&
      next &&
      visual.place.topics.includes(next);
    change(
      {
        journey: route?.id,
        step: n,
        scene: defaultScene(n),
        view: route
          ? route === study
            ? !topic || explicitStep
              ? view
              : (departure?.view ?? "network")
            : // The mechanism explains a new topic best. Links without a view
              // keep their original meaning and open the network.
              "mechanism"
          : journeyStep(n).view,
        map: undefined,
        site: keepSite
          ? visual.place.id
          : route && route === study && topic && !explicitStep
            ? departure?.site
            : undefined,
        topic: "",
      },
      {
        stay: explicitStep === "diagram",
        fromNode:
          explicitStep === "diagram" &&
          visual.kind === "network" &&
          focus !== next
            ? focus
            : undefined,
      },
    );
  };
  const selectStep = (n: number) => go(n, study, true);
  // Swiping reads the lesson. It never skips into the quiz or out of a detour.
  const swipe = useStepSwipe((turn) => {
    const next = step + turn;
    if (!topic && !last && next >= 1 && next < titles.length) go(next);
  });
  const resumeStudy = (id: string, n: number) =>
    go(n, routes.find((route) => route.id === id) ?? null, true);
  const openMap = () => {
    setExpanded(false);
    change({ view: "network", map: "all", site: undefined, topic: "" });
  };
  const inspect = (id: string, fromCanvas = false) => {
    // A topic in the visible journey overview is a step selection. Keep
    // quiz reviews, full-map exploration and unrelated topics as detours.
    if (
      fromCanvas &&
      study &&
      !last &&
      !all &&
      !expanded &&
      sheet === null &&
      (!topic || (!trail.length && study.topics.includes(topic)))
    ) {
      const index = study.topics.indexOf(id);
      if (index >= 0) return go(index + 1, study, "diagram");
    }
    // Restoring the panel would clip the start of a neighbour's path.
    // Selecting the centre still opens the reading panel.
    const neighbour =
      fromCanvas &&
      sheet === null &&
      (visual.kind === "all" ||
        (visual.kind === "network" && id !== sceneTopic));
    if (!neighbour) setExpanded(false);
    const keepSite =
      fromCanvas && visual.kind === "site" && visual.place.topics.includes(id);
    const follow =
      visual.kind === "all" ||
      state.map === "focus" ||
      visual.kind === "network" ||
      visual.kind === "site" ||
      visual.kind === "mechanism";
    change(
      {
        view: visual.kind === "all" ? "network" : view,
        topic: id,
        site: keepSite ? visual.place.id : undefined,
        map: isLinked(id) && follow ? "focus" : undefined,
      },
      { stay: fromCanvas && sheet === null },
    );
  };
  const selectTopic = (id: string) => {
    setExpanded(false);
    // Explicitly reopening the current item counts after opt-in.
    if (id === focus) observed.current = null;
    // Library routes use a centred neighbourhood for older topics too.
    change({
      view: visual.kind === "all" ? "network" : view,
      topic: id,
      site: undefined,
      map: isLinked(id) ? "focus" : undefined,
    });
  };
  const choose = (mode: "anatomy" | "mechanism", id: string, site?: string) => {
    if (id === focus) observed.current = null;
    setExpanded(false);
    change(
      {
        view: mode,
        topic: id === focus ? topic : id,
        map: isLinked(id) ? "focus" : undefined,
        site,
      },
      { destination: "atlas" },
    );
  };
  const mapProps = {
    catalog,
    highlight,
    hover,
    inspect: (id: string) => inspect(id, true),
    showEdge: (index: number) => setSheet(index),
  };
  const selected = catalog[topic];
  const anatomy = ["location", "priming"].includes(topic);
  const targetScene = ["capture", "antigen", "bcr"].includes(topic)
    ? 2
    : ["processing", "peptide", "mhc"].includes(topic)
      ? 3
      : 4;
  const sceneVisible =
    state.map !== "focus" &&
    (anatomy
      ? view === "anatomy"
      : view === "mechanism" && state.scene === targetScene);
  const detail = focus ? requiredItem(catalog, focus) : undefined;
  const ids = focus
    ? relatedTopics(focus, overview?.topics ?? requiredItem(related, focus))
    : (current?.items ?? []);
  const alternateView =
    current &&
    (view !== current.view ||
      (view === "mechanism" && state.scene !== defaultScene(step)));
  // Someone with no saved place, still on the opening step.
  const newcomer =
    !study && !topic && step === 1 && !alternateView && !learning?.latest;
  const startBasics = () =>
    go(
      1,
      routes.find((route) => route.id === "defences"),
    );
  const contextTopic =
    view === "anatomy"
      ? "location"
      : view === "network"
        ? "comparison"
        : state.scene === 2
          ? "capture"
          : state.scene === 3
            ? "processing"
            : "recognition";
  const refs = [
    ...new Set(
      (focus
        ? [focus]
        : study
          ? study.topics
          : current
            ? [
                ...current.concepts,
                ...current.items,
                ...(view === "network"
                  ? ["capture", "processing", "recognition"]
                  : []),
                contextTopic,
              ]
            : []
      ).flatMap((id) => requiredItem(catalog, id).claims),
    ),
  ];

  const lesson = focus || `${study?.id ?? contextTopic}-${step}`;
  const matching = findTopics(catalog, routes, filter)
    .filter(
      (id) => panel !== "library" || inGroup(requiredItem(catalog, id), group),
    )
    .filter((id) => {
      if (!visits || panel !== "library" || scope === "All") return true;
      const status = discovery(id, visits);
      if (scope === "Visited") return status === "Visited";
      return scope === "Unvisited"
        ? status === "New" || status === "Unvisited"
        : status === "New" || status === "Updated";
    });
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [step, topic, view, study]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (state.evidence || panel || sheet !== null) return;
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        setExpanded(false);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!document.querySelector("dialog[open]")) show("search");
      }
    }
    // Browser history bypasses change() and does not request heading focus.
    const historyNavigation = () => setAnnounceHeading(true);
    window.addEventListener("popstate", historyNavigation);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("popstate", historyNavigation);
      window.removeEventListener("keydown", shortcut);
    };
  }, [state.evidence, panel, sheet]);
  const viewEvidence = (
    <Button
      variant="ghost"
      className="evidence mt-4 min-h-9 text-sm font-[550] text-secondary-foreground hover:text-accent-foreground"
      onClick={() => {
        visit?.("evidence_opened");
        change({ evidence: true });
      }}
    >
      <BookOpen />
      View evidence
      <ChevronRight />
    </Button>
  );
  const menu = (
    <>
      <Button variant="ghost" className={all ? "active" : ""} onClick={openMap}>
        <Compass />
        Explore
      </Button>
      <Button
        variant="ghost"
        className={!all ? "active" : ""}
        onClick={() => show("journeys")}
      >
        <RouteIcon />
        Journeys
      </Button>
      <Button variant="ghost" onClick={() => show("library")}>
        <Library />
        Library
      </Button>
      <a className="nav-link whitespace-nowrap" href="/guide">
        <BookOpen aria-hidden="true" />
        Study guide
      </a>
      <a className="nav-link" href="/practice">
        <Dices aria-hidden="true" />
        Practice
      </a>
    </>
  );
  return (
    <>
      <header className="relative z-10 flex h-(--header) items-center border-b bg-header px-[2.45vw] mobile:px-4">
        {!canvasExpanded && (
          <SkipLink target="reading">
            {all ? "Skip to network directory" : "Skip to current step"}
          </SkipLink>
        )}
        <SkipLink target="atlas">Skip to interactive atlas</SkipLink>
        <a
          className="brand flex items-center gap-2.5 font-title text-[21px] font-extrabold tracking-tight whitespace-nowrap mobile:gap-2 mobile:text-[19px] mobile:[&>img]:size-7.25"
          href="/"
        >
          <img src="/mark.svg" alt="" width="34" height="34" />
          Immune Routes
        </a>
        <nav className="flex h-full items-center mobile:hidden">{menu}</nav>
        <div className="tools ml-auto flex items-center gap-4 mobile:gap-0.75">
          <div className="relative flex items-center">
            <Button
              variant="toolbar"
              className="bg-field pr-15 pl-3 text-caption font-normal text-muted-foreground"
              aria-label="Search atlas..."
              aria-keyshortcuts="Meta+k Control+k"
              onClick={() => show("search")}
            >
              <Search />
              <span>Search</span>
            </Button>
            <kbd
              className="pointer-events-none absolute right-3 rounded-sm border bg-card px-1.25 py-px font-sans text-xs text-muted-foreground compact:hidden"
              aria-hidden="true"
            >
              ⌘ K
            </kbd>
          </div>
          <Button
            variant="toolbar"
            aria-label="Share"
            onClick={() => show("share")}
          >
            <Share2 />
            <span>Share</span>
          </Button>
          <Button
            variant="icon"
            className="mobile:hidden [&>.lucide]:size-5"
            aria-label="Help and about"
            onClick={() => show("help")}
          >
            <CircleHelp />
          </Button>
          {controls}
          <Button
            variant="icon"
            className="hidden mobile:inline-flex mobile:w-9"
            aria-label="Menu"
            onClick={() => show("menu")}
          >
            <Menu />
          </Button>
        </div>
      </header>
      <main className={canvasExpanded ? "expanded" : ""} data-quiz={quizzing}>
        {!all && !expanded && (
          <div
            key={[study?.id, step, topic].join()}
            className="mobile-intro relative hidden px-4 pt-3 text-sm leading-snug font-medium text-foreground mobile:block"
          >
            <div className="mb-0.5 flex items-center justify-between gap-3 text-caption font-semibold text-primary">
              <span>
                {`${topic ? "Exploring from " : ""}${study?.title ?? "Linked recognition"}`}
              </span>
              {newcomer && (
                <Button
                  variant="link"
                  className="-my-3 min-h-11 shrink-0"
                  onClick={startBasics}
                >
                  Start with the basics <ArrowRight />
                </Button>
              )}
            </div>
            <span>
              {topic
                ? detail?.title
                : last
                  ? "Time to see what stuck."
                  : (study?.question ??
                    (newcomer
                      ? `See how your immune system works in ${routes.length + 1} short illustrated journeys.`
                      : step === 1
                        ? "What do a B cell and a helper T cell each recognise?"
                        : titles[step - 1]))}
            </span>
          </div>
        )}
        <Canvas
          progress={visits}
          {...mapProps}
          previousTopic={previousTopic}
          lessonTopics={study?.topics}
          quiz={quizzing && !solved}
          quizStage={
            quizzing && !solved ? (
              <QuizStage
                topics={study?.topics ?? journeyStep(1).items}
                catalog={catalog}
                again={!!outcome.again}
                inspect={inspect}
              />
            ) : undefined
          }
          visual={visual}
          layout={loaderData.layout}
          focus={answerTopic ?? sceneTopic}
          mascot={commentary}
          state={answerTopic ? { ...state, view: "mechanism" } : state}
          expanded={expanded}
          toggle={() => setExpanded(!expanded)}
          reportFailure={reportFailure}
          sources={() => setSheet("sources")}
          browse={() =>
            answerTopic
              ? setSheet("mechanism")
              : visual.kind === "all" || view === "network"
                ? all
                  ? go(step)
                  : openMap()
                : setSheet(view)
          }
          switchView={(mode) => {
            if (visual.kind === "all" && mode !== "network") setSheet(mode);
            else change({ view: mode });
          }}
        >
          {study && !all && !expanded && (
            <StudyMap
              progress={visits}
              study={study}
              catalog={catalog}
              active={studyTopic}
              browse={() => show("journeys")}
              select={(id) => selectStep(study.topics.indexOf(id) + 1)}
            />
          )}
        </Canvas>
        {all && !canvasExpanded && (
          <Directory progress={visits} {...mapProps} resume={() => go(step)}>
            {commentary && <AtlasLine>{mapLine}</AtlasLine>}
          </Directory>
        )}
        {/* An expanded picture must not cost the reader their attempt. */}
        {!all && (!canvasExpanded || last) && (
          <Card
            hidden={canvasExpanded}
            as="aside"
            className="atlas-panel"
            aria-label="Guided journey"
            data-direction={direction}
            {...swipe}
          >
            <div className="journey-head">
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="ghost"
                  className="eyebrow"
                  onClick={() => show("journeys")}
                >
                  <RouteIcon />
                  All {routes.length + 1} journeys <ChevronRight />
                </Button>
                <Button
                  variant="icon"
                  className="-my-1 -mr-1.5 h-7.5 w-8 [&>.lucide]:size-5"
                  title="All steps"
                  aria-label="All steps"
                  onClick={() => show("steps")}
                >
                  <List />
                </Button>
              </div>
              <h1>{study?.title ?? "Linked recognition"}</h1>
              <div
                className="progress flex items-center gap-1.25"
                data-solved={!!solved}
              >
                {titles.map((title, i) => (
                  <Button
                    variant="ghost"
                    title={title}
                    key={title}
                    className={step > i ? "filled" : ""}
                    aria-label={"Step " + (i + 1) + ": " + title}
                    aria-current={step === i + 1 ? "step" : undefined}
                    onClick={() => selectStep(i + 1)}
                  />
                ))}
                <span>{`Step ${step} of ${titles.length}`}</span>
              </div>
            </div>
            <div ref={body} className="body">
              {selected && (
                <div className="mb-2 text-caption text-secondary-foreground">
                  <span>
                    {`Exploring from ${study?.title ?? "Linked recognition"} · ${titles[step - 1]}`}
                  </span>
                  {prior && previousTopic && (
                    <Button
                      variant="link"
                      className="mt-1 flex text-left"
                      onClick={() =>
                        change(
                          {
                            ...prior,
                            journey: prior.journey,
                            site: prior.site,
                            map: prior.map,
                          },
                          { path: trail.slice(0, -1) },
                        )
                      }
                    >
                      <ArrowLeft />
                      <span>
                        {`Back to ${requiredItem(catalog, previousTopic).title}`}
                      </span>
                    </Button>
                  )}
                </div>
              )}
              {detail && (
                <span className="eyebrow">
                  <span>{detail.kind}</span>
                  {focus && visits && (
                    <VisitLabel status={discovery(focus, visits)} />
                  )}
                </span>
              )}
              {!selected && alternateView && !last && (
                <Button variant="action" onClick={() => go(step)}>
                  <CornerUpLeft />
                  <span>{`Return to step ${step}`}</span>
                </Button>
              )}
              <div className="step-heading grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
                <h2
                  id="reading"
                  tabIndex={-1}
                  aria-live={announceHeading ? "polite" : "off"}
                >
                  <span key={lesson}>{detail?.title || titles[step - 1]}</span>
                </h2>
                {(!last || selected) && (
                  <>
                    {alternateView && !selected && (
                      <h3 className="context-heading col-span-full row-start-2">
                        {requiredItem(catalog, contextTopic).title}
                      </h3>
                    )}
                    <p
                      className="lesson-explanation col-span-full mb-0"
                      key={lesson}
                    >
                      {detail?.description ||
                        (alternateView
                          ? requiredItem(catalog, contextTopic).description
                          : step === 1
                            ? linkedIntro
                            : step === 4
                              ? requiredItem(catalog, "comparison").description
                              : requiredItem(catalog, current!.concepts[0])
                                  .description)}
                    </p>
                  </>
                )}
                {voice &&
                  (focus ? (
                    <AtlasAside topic={focus} {...voice} />
                  ) : last ? (
                    <AtlasAside quiz={study?.id ?? "linked"} {...voice} />
                  ) : !alternateView && current?.speaker ? (
                    <Cast
                      key={location.key}
                      speaker={current.speaker}
                      scriptIndex={scriptIndex}
                      setScriptIndex={setScriptIndex}
                      {...voice}
                    />
                  ) : (
                    <AtlasAside topic={contextTopic} {...voice} />
                  ))}
              </div>
              {commentaryError && panel !== "account" && (
                <p role="alert">{commentaryError}</p>
              )}
              {/* Keep the current attempt alive during a topic detour. */}
              {last && (
                <div hidden={!!selected}>
                  <Quiz
                    key={study?.id}
                    study={study}
                    catalog={catalog}
                    visit={visit}
                    restart={() => go(1)}
                    report={setOutcome}
                    solved={finishJourney}
                    finish={
                      <Finish
                        line={commentary ? finishLines[journeyId] : undefined}
                        solved={solvedHere.length}
                        total={routes.length + 1}
                        settings={!learning && progress.settings}
                      >
                        {learning && (
                          <Button
                            type="button"
                            className="mt-3"
                            disabled={learning.journeys[journeyId]?.finished}
                            onClick={finishJourney}
                          >
                            {learning.journeys[journeyId]?.finished
                              ? "Journey finished"
                              : "Finish journey"}
                          </Button>
                        )}
                      </Finish>
                    }
                    startNext={(id) =>
                      go(
                        1,
                        routes.find((route) => route.id === id),
                      )
                    }
                  />
                  {viewEvidence}
                  <Button
                    variant="action"
                    className="mt-2 flex"
                    onClick={() => show("journeys")}
                  >
                    <RouteIcon /> Choose another journey <ArrowRight />
                  </Button>
                </div>
              )}
              {(!last || selected) && (
                <>
                  {!study && !selected && step === 1 && !alternateView && (
                    <>
                      <ContinueReading
                        data={learning}
                        studies={routes}
                        resume={resumeStudy}
                      />
                      {newcomer && (
                        <div className="welcome">
                          <p>
                            See how your immune system spots, remembers and
                            sometimes misreads the world. {routes.length + 1}{" "}
                            short illustrated journeys, each with its sources.
                          </p>
                          <Button variant="row" onClick={startBasics}>
                            <Sparkles data-icon="inline-start" />
                            <span>
                              <b>New to immunology?</b>
                              <small>Start with Two arms of immunity</small>
                            </span>
                            <ArrowRight data-icon="inline-end" />
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                  {overview && focus && (
                    <div className="study">
                      <DrawingBoundary
                        place="reading"
                        scene={focus}
                        report={reportFailure}
                      >
                        <Example
                          id={focus}
                          catalog={catalog}
                          inspecting={!!topic}
                        />
                      </DrawingBoundary>
                    </div>
                  )}
                  {!study &&
                    !selected &&
                    !alternateView &&
                    predictions[step] && (
                      <Predict key={step} {...predictions[step]} />
                    )}
                  {study && !selected && step === recallStep(study) && (
                    <Recall
                      key={study.id}
                      seed={study.id}
                      topics={study.topics.slice(0, step - 1)}
                      catalog={catalog}
                    />
                  )}
                  {selected && overview && overview !== study && (
                    <Button
                      variant="action"
                      onClick={() =>
                        go(overview.topics.indexOf(topic) + 1, overview)
                      }
                    >
                      <RouteIcon /> <span>{`Join ${overview.title}`}</span>{" "}
                      <ArrowRight />
                    </Button>
                  )}
                  {selected && !overview && !sceneVisible && (
                    <Button
                      variant="action"
                      onClick={() =>
                        change(
                          anatomy
                            ? {
                                view: "anatomy",
                                map: undefined,
                                site: undefined,
                              }
                            : {
                                view: "mechanism",
                                scene: targetScene,
                                map: undefined,
                                site: undefined,
                              },
                          { destination: "atlas" },
                        )
                      }
                    >
                      {anatomy ? <MapPin /> : <Microscope />}
                      <span>{anatomy ? "See anatomy" : "See mechanism"}</span>
                      <ArrowRight />
                    </Button>
                  )}
                  {visual.kind === "site" && (
                    <details key={visual.place.id} className="my-4">
                      <summary className="cursor-pointer rounded-lg border border-input bg-card p-3 font-semibold text-primary">
                        In this drawing · {visual.place.topics.length} topics
                      </summary>
                      {visual.place.points.map(([region, , , topics]) => (
                        <div key={region}>
                          <h3 className="mt-4 mb-2 text-sm text-muted-foreground">
                            {region}
                          </h3>
                          <Topics
                            ids={topics}
                            progress={visits}
                            catalog={catalog}
                            select={mapProps.inspect}
                            hover={hover}
                          />
                        </div>
                      ))}
                    </details>
                  )}
                  <div className="topic-heading flex flex-wrap items-center justify-between gap-2">
                    <h3>
                      {detail
                        ? "Related concepts"
                        : step === 1 && view === "network"
                          ? "In this view"
                          : "Explore further"}
                    </h3>
                    {viewEvidence}
                  </div>
                  <Topics
                    ids={ids}
                    progress={visits}
                    catalog={catalog}
                    select={inspect}
                    hover={hover}
                  />
                </>
              )}
            </div>
            <div className="footer flex items-center gap-2.5">
              {selected ? (
                <Button key="resume" onClick={() => go(step)}>
                  <CornerUpLeft />
                  Resume journey
                </Button>
              ) : (
                <>
                  {step > 1 && (
                    <Button
                      variant="back"
                      aria-label="Previous step"
                      onClick={() => go(step - 1)}
                    >
                      <ArrowLeft />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    className="step-count"
                    aria-label={`Step ${step} of ${titles.length}, show the list`}
                    onClick={() => show("steps")}
                  >
                    {`${step} of ${titles.length}`}
                  </Button>
                  {solved ? (
                    <Button
                      key="next-journey"
                      className="next-journey"
                      onClick={() =>
                        go(
                          1,
                          routes.find((route) => route.id === solved.next.id),
                        )
                      }
                    >
                      Next journey
                      <ArrowRight />
                    </Button>
                  ) : last ? (
                    <Button
                      key="check"
                      type="submit"
                      form={quizForm}
                      disabled={!outcome.ready}
                    >
                      <span>{outcome.retry ? "Retry" : "Check answer"}</span>
                      <ArrowRight />
                    </Button>
                  ) : (
                    <Button onClick={() => go(step + 1)}>
                      Next step
                      <ArrowRight />
                    </Button>
                  )}
                </>
              )}
            </div>
          </Card>
        )}
      </main>
      <footer>
        <NoticeLinks />
      </footer>
      {sheet !== null && !state.evidence && (
        <DiagramDialog
          sheet={sheet}
          progress={visits}
          mascot={commentary}
          close={() => setSheet(null)}
          visual={visual}
          catalog={catalog}
          refs={refs}
          evidence={evidence}
          inspect={mapProps.inspect}
          focus={sceneTopic}
          pick={choose}
        />
      )}
      {state.evidence && (
        <Dialog
          title="Evidence"
          mascot={commentary}
          close={() =>
            isRecord(historyState) && historyState.openedEvidence === true
              ? void navigate(-1)
              : change({ evidence: false }, { replace: true })
          }
        >
          <Sources ids={refs} evidence={evidence} startHere />
        </Dialog>
      )}
      {panel && panel !== "account" && (
        <Dialog
          key={panel}
          describedBy={panel === "share" ? "share-intro" : undefined}
          title={
            {
              search: "Search atlas",
              share: "Share this view",
              help: "About Immune Routes",
              library: "Atlas library",
              journeys: "Guided journeys",
              steps: study?.title ?? "Linked recognition",
              menu: "Menu",
            }[panel]
          }
          close={() => show(null)}
        >
          {commentary && (
            <div className="book-note mb-3 flex items-center gap-2.5 text-sm text-secondary-foreground">
              <BookIcon />
              <span
                aria-live={
                  panel === "search" || panel === "library"
                    ? "polite"
                    : undefined
                }
              >
                {panel === "search" || panel === "library"
                  ? (searchAside(filter) ?? panelLines[panel])
                  : panelLines[panel]}
              </span>
            </div>
          )}
          {panel === "share" && <Share state={state} />}
          {panel === "menu" && (
            <div className="grid gap-1 [&>button]:justify-start [&>button]:p-3">
              {menu}
              <Button variant="ghost" onClick={() => show("help")}>
                <CircleHelp />
                Help and about
              </Button>
            </div>
          )}
          {(panel === "search" || panel === "library") && (
            <>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (filter.trim() && matching[0]) selectTopic(matching[0]);
                }}
              >
                <Input
                  type="search"
                  enterKeyHint="go"
                  aria-label="Search terms"
                  aria-controls="atlas-results"
                  placeholder="Search cells, molecules, interactions..."
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
              </form>
              {panel === "library" && (
                <fieldset className="chips">
                  <legend className="sr-only">Kind of topic</legend>
                  {topicGroups.map((item) => (
                    <Button
                      key={item}
                      variant="tab"
                      aria-pressed={group === item}
                      onClick={() => setGroup(item)}
                    >
                      {item === "All" ? "Everything" : item}
                    </Button>
                  ))}
                </fieldset>
              )}
              {!learning && panel === "library" && progress.settings && (
                <details className="my-2 text-sm">
                  <summary className="cursor-pointer font-semibold text-primary">
                    Save progress beyond this visit
                  </summary>
                  {progress.settings}
                </details>
              )}
              {visits && panel === "library" && (
                <div className="my-2 flex flex-wrap gap-1">
                  {(
                    ["All", "Unvisited", "Visited", "New & updated"] as const
                  ).map((item) => (
                    <Button
                      key={item}
                      variant="tab"
                      className="px-2 text-caption"
                      aria-pressed={scope === item}
                      onClick={() => setScope(item)}
                    >
                      {item}
                    </Button>
                  ))}
                </div>
              )}
              <SearchStatus
                id="atlas-results"
                count={matching.length}
                empty={
                  scope === "All" && group === "All"
                    ? "No results. Try “B cell” or “MHC”."
                    : "No topics match this filter."
                }
              />
              {matching.length > 0 && (
                <Topics
                  ids={matching}
                  catalog={catalog}
                  select={selectTopic}
                  progress={visits}
                />
              )}
            </>
          )}
          {panel === "steps" && (
            <>
              {titles.map((title, i) => (
                <Button
                  variant="row"
                  className="mt-2"
                  key={title}
                  aria-current={step === i + 1 ? "step" : undefined}
                  onClick={() => selectStep(i + 1)}
                >
                  <Badge className="step-number">{i + 1}</Badge>
                  <span>
                    {title}
                    {visits && (i === titles.length - 1 || study) && (
                      <small className="block text-caption text-muted-foreground">
                        {discovery(
                          study?.topics[i] ?? "quiz-" + journeyId,
                          visits,
                        )}
                      </small>
                    )}
                  </span>
                  <ChevronRight data-icon="inline-end" />
                </Button>
              ))}
              <Button
                variant="action"
                className="mt-2 flex"
                onClick={() => show("journeys")}
              >
                <RouteIcon /> All journeys <ArrowRight />
              </Button>
            </>
          )}
          {panel === "journeys" && (
            <>
              <a className="text-primary underline" href="/guide">
                Browse the study guide
              </a>
              <ContinueReading
                data={visits}
                studies={routes}
                resume={resumeStudy}
              />
              {progress.settings}
              <StudyList
                data={visits}
                catalog={catalog}
                solved={solvedHere}
                studies={routes}
                current={study}
                start={(route) => {
                  const saved = checkpoint(visits, route);
                  go(
                    saved && !saved.finished ? saved.step : 1,
                    route ?? null,
                    true,
                  );
                }}
              />
            </>
          )}
          {panel === "help" && (
            <>
              <div className="eyebrow">
                <Info />
                Educational prototype
              </div>
              <p>
                {routes.length + 1} illustrated journeys through the immune
                system. Independent scientific review is pending.
              </p>
              <dl className="tips">
                {tips.map(([Icon, term, text]) => (
                  <div key={term}>
                    <Icon aria-hidden="true" />
                    <dt>{term}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
              <NoticeLinks />
              {setting}
              <Button className="mt-2.5" onClick={() => show("library")}>
                Open library
                <ArrowRight />
              </Button>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
