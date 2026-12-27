import type { Entry } from "@repo/knowledge-base";
import { edges } from "@repo/knowledge-base/network";
import Detail from "@repo/visualisations/Detail";
import Network from "@repo/visualisations/Network";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  ChevronDown,
  Dna,
  Frame,
  MapPin,
  Maximize,
  Minimize,
  Minus,
  Move,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Waypoints,
} from "lucide-react";
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { Button } from "@/components/ui/button";

import { BookIcon } from "./AtlasBook";
import { AtlasMap, topicAt } from "./AtlasMap";
import { Connections } from "./Connections";
import { DrawingBoundary } from "./DrawingBoundary";
import type { Visual } from "./explore";
import type { Layout } from "./graph-layout.server";
import type { AtlasState, View } from "./journey";
import { discovery } from "./learning";
import { Mechanisms } from "./Mechanisms";
import { labelledLimit, type Neighbours } from "./neighbourhood";
import { NetworkTransition } from "./NetworkTransition";
import {
  applyRate,
  diagramFrames,
  inspectedFrame,
  Playback,
  SpeedButton,
  usePlaybackRate,
} from "./Playback";
import type { Progress } from "./progress";
import { Sites } from "./Sites";
import { TopicGlyph } from "./TopicGlyph";
import { useDiagramZoom } from "./use-diagram-zoom";
import { VisitMark } from "./VisitMark";
import { WebNetwork } from "./WebNetwork";

const modes = [
  ["network", "Network", Waypoints],
  ["anatomy", "Anatomy", MapPin],
  ["mechanism", "Mechanism", Dna],
] as const;

type CanvasProps = {
  progress: Progress | null;
  previousTopic?: string | undefined;
  lessonTopics?: readonly string[] | undefined;
  mascot: boolean;
  quiz: boolean;
  // Takes the place of the diagram and its tools while a question is open.
  quizStage?: ReactNode;
  state: AtlasState;
  visual: Visual;
  catalog: Record<string, Entry>;
  layout: Layout;
  focus: string;
  highlight: string;
  hover: (id: string) => void;
  inspect: (id: string) => void;
  showEdge: (index: number) => void;
  switchView: (view: View) => void;
  browse: () => void;
  sources: () => void;
  expanded: boolean;
  toggle: () => void;
  reportFailure: () => void;
  children?: ReactNode;
};

export function Canvas(props: CanvasProps) {
  const {
    visual,
    focus,
    state,
    expanded,
    toggle,
    mascot,
    browse,
    children,
    catalog,
    quizStage,
  } = props;
  const root = useRef<HTMLElement>(null);
  const moveFocus = useRef<{ from: string; to: string } | null>(null);
  const [paused, setPaused] = useState(false);
  const [highlightLesson, setHighlightLesson] = useState(true);
  function inspect(id: string) {
    moveFocus.current =
      id !== focus &&
      root.current?.querySelector(
        ".diagram :focus-visible, .network-actions dialog :focus-visible",
      )
        ? { from: focus, to: id }
        : null;
    props.inspect(id);
  }
  useEffect(() => {
    const pending = moveFocus.current;
    // Wait until navigation actually leaves the topic where the key was
    // pressed, so an initial hydration effect cannot consume the move early.
    if (!pending || focus === pending.from) return;
    moveFocus.current = null;
    if (focus !== pending.to) return;
    // Keep focus on a surviving control. A change of illustration can
    // detach the original marker even when starting from a lesson.
    if (document.activeElement !== document.body) return;
    const marker = root.current?.querySelector<SVGElement>(
      '.diagram [role="button"][aria-current="true"]',
    );
    (marker ?? root.current)?.focus({ preventScroll: true });
  }, [focus]);
  useOffscreen(root);
  // On a phone the explanation slides over this pinned section. Never leave
  // keyboard focus on a control underneath it.
  useEffect(() => {
    const section = root.current;
    function uncover({ target }: FocusEvent) {
      const sheet = section?.parentElement?.querySelector("aside");
      if (
        section &&
        sheet &&
        target instanceof Element &&
        target !== section &&
        getComputedStyle(section).position === "sticky" &&
        target.getBoundingClientRect().bottom >
          sheet.getBoundingClientRect().top
      )
        window.scrollTo(0, 0);
    }
    section?.addEventListener("focusin", uncover);
    return () => section?.removeEventListener("focusin", uncover);
  }, []);
  const [play, setPlay] = useState(0);
  const { scene } = state;
  const view = visual.kind === "all" ? "network" : state.view;
  const site = visual.kind === "site" ? visual.place : undefined;
  const mechanism = visual.kind === "mechanism" ? visual.mechanism : undefined;
  const title =
    view === "network"
      ? state.map === "all"
        ? "Back to journey"
        : "Full network"
      : view === "anatomy"
        ? (site?.title ?? "Lymph node")
        : (mechanism?.title ??
          (scene === 2
            ? "Antigen capture"
            : scene === 3
              ? "Peptide display"
              : "Recognition"));
  const lesson = visual.kind === "linked" || visual.kind === "detail";
  // Selecting another point in the same scene keeps its camera, SVG and clock.
  const key = lesson
    ? view + scene
    : visual.kind +
      (visual.kind === "all" ? "" : (site?.id ?? mechanism?.id ?? focus));
  const preview = !children && !expanded && visual.kind === "linked" && !focus;
  const stage = (links: Neighbours = [], selection = "") => (
    <Stage
      key={key + ":" + selection}
      {...props}
      links={links}
      highlightLesson={highlightLesson}
      play={play}
      inspect={inspect}
    />
  );
  return (
    <section
      ref={root}
      id="atlas"
      tabIndex={-1}
      className="canvas relative isolate flex min-w-0 flex-1 flex-col"
      aria-label="Interactive atlas"
      data-paused={!lesson && paused}
      data-rail={!!children}
    >
      <div className="top-controls absolute z-10 flex items-center justify-between">
        <div className="switch box flex items-center gap-0.5 rounded-xl border bg-card p-1">
          {modes.map(([id, label, Icon]) => (
            <Button
              variant="tab"
              key={id}
              aria-pressed={view === id}
              onClick={() => props.switchView(id)}
            >
              <Icon />
              {label}
            </Button>
          ))}
        </div>
        {quizStage ? null : preview ? (
          <Button variant="ghost" className="atlas-preview" onClick={browse}>
            <span className="specimens">
              {["macrophage", "neutrophil", "nk", "dendritic"].map((id) => (
                <TopicGlyph key={id} id={id} kind="Cell" size={38} />
              ))}
            </span>
            <span>
              {`Explore ${
                Object.values(catalog).filter((e) => e.kind === "Cell").length
              } cells · ${edges.length} connections`}
            </span>{" "}
            <ChevronDown />
          </Button>
        ) : (
          <Button
            variant="ghost"
            className="place"
            title={title}
            onClick={browse}
          >
            {/* The scene pickers open a list. The two maps swap places. */}
            {view === "anatomy" ? (
              <MapPin />
            ) : view === "mechanism" ? (
              <Dna />
            ) : visual.kind === "all" ? (
              <ArrowLeft />
            ) : (
              <Waypoints />
            )}
            <span>{title}</span> {view !== "network" && <ChevronDown />}
          </Button>
        )}
      </div>
      <DrawingBoundary
        place="atlas"
        scene={[state.journey, state.step, key, focus, !!quizStage].join("/")}
        report={props.reportFailure}
      >
        {quizStage ? (
          <div className="viewport" data-view="quiz">
            {quizStage}
          </div>
        ) : lesson ? (
          <Playback
            key={key}
            frames={diagramFrames(view, scene)}
            inspecting={focus}
            selection={inspectedFrame(view, scene, focus)}
            quiz={props.quiz}
          >
            {stage()}
          </Playback>
        ) : visual.kind === "network" || visual.kind === "all" ? (
          // One boundary around both, so a topic can travel between them. The
          // full map has no centre, even when a lesson topic is waiting.
          <NetworkTransition
            root={root}
            layout={props.layout}
            focus={visual.kind === "all" ? "" : focus}
            paused={paused}
            previousTopic={props.previousTopic}
            lessonTopics={props.lessonTopics}
          >
            {(links) =>
              visual.kind === "network" ? (
                <Connections
                  progress={props.progress}
                  key={focus}
                  links={links}
                  focus={focus}
                  catalog={catalog}
                  inspect={inspect}
                  highlight={highlightLesson}
                  toggle={() => setHighlightLesson(!highlightLesson)}
                >
                  {stage}
                </Connections>
              ) : (
                stage()
              )
            }
          </NetworkTransition>
        ) : (
          stage()
        )}
      </DrawingBoundary>
      {visual.kind === "all" && !quizStage && (
        <div className="map-key">
          <span>Cells</span>
          <span>Locations</span>
          <span>Molecules &amp; structures</span>
          <span>Other topics</span>
        </div>
      )}
      {!lesson && !props.quiz && !quizStage && (
        <div className="playback box flex items-center">
          <Button
            variant="control"
            className="size-8.5 text-secondary-foreground mobile:min-w-0"
            onClick={() => setPaused(!paused)}
            aria-label={paused ? "Play diagram" : "Pause diagram"}
            title={paused ? "Play diagram" : "Pause diagram"}
          >
            {paused ? <Play /> : <Pause />}
          </Button>
          <Button
            variant="control"
            className="size-8.5 text-secondary-foreground mobile:min-w-0"
            data-replay=""
            title="Replay diagram"
            aria-label="Replay diagram"
            onClick={() => {
              setPaused(false);
              setPlay((n) => n + 1);
            }}
          >
            <RotateCcw />
          </Button>
          <SpeedButton label="Diagram" />
        </div>
      )}
      {visual.kind !== "all" && !quizStage && (
        <Button
          variant="ghost"
          className="diagram-sources"
          aria-label="Diagram sources"
          onClick={props.sources}
        >
          <BookOpen />
          <span>Diagram sources</span>
        </Button>
      )}
      {!quizStage && (
        <Button
          variant="icon"
          className="box expand border bg-card"
          title={expanded ? "Show journey" : "Expand canvas"}
          aria-label={expanded ? "Show journey" : "Expand canvas"}
          onClick={toggle}
        >
          {expanded && mascot && <BookIcon size={28} />}
          {expanded ? <Minimize /> : <Maximize />}
        </Button>
      )}
      {children}
    </section>
  );
}

// Decorative loops cost battery on a phone while the reader is further down
// the page, or while the reading sheet covers a pinned diagram. Captions keep
// their own time.
function useOffscreen(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const canvas = root.current!;
    let frame = 0;
    function check() {
      frame = 0;
      const box = canvas.querySelector(".viewport")?.getBoundingClientRect();
      if (!box) return;
      const top = Math.max(0, box.top);
      const bottom = Math.min(innerHeight, box.bottom);
      const over =
        bottom - top > 24 &&
        document.elementFromPoint(
          box.left + box.width / 2,
          top + Math.min(24, (bottom - top) / 2),
        );
      const covered =
        !over || (!canvas.contains(over) && !over.closest("dialog"));
      canvas.toggleAttribute("data-offscreen", covered);
    }
    function schedule() {
      frame ||= requestAnimationFrame(check);
    }
    const observer = new IntersectionObserver(schedule, {
      threshold: [0, 0.1],
    });
    observer.observe(canvas);
    document.addEventListener("scroll", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("scroll", schedule);
      canvas.removeAttribute("data-offscreen");
    };
  }, [root]);
}

type DrawingProps = CanvasProps & {
  links: Neighbours;
  highlightLesson: boolean;
};

function Illustration({
  progress,
  links,
  highlightLesson,
  visual,
  state,
  catalog,
  focus,
  layout,
  highlight,
  hover,
  inspect,
  showEdge,
}: DrawingProps) {
  switch (visual.kind) {
    case "all":
      return <AtlasMap {...{ catalog, layout, highlight, hover, progress }} />;
    case "network":
      return (
        <WebNetwork
          {...{
            catalog,
            focus,
            inspect,
            showEdge,
            links,
            highlightLesson,
            progress,
          }}
        />
      );
    case "site":
      return (
        <Sites {...{ catalog, focus, inspect, progress }} site={visual.place} />
      );
    case "mechanism":
      return <Mechanisms {...{ catalog, focus, inspect }} />;
    case "linked":
      return (
        <Network
          topic={focus}
          inspect={inspect}
          nodeMark={(id) => {
            const status = discovery(id, progress);
            return {
              description: status,
              icon: <VisitMark status={status} size={38} />,
            };
          }}
        />
      );
    case "detail": {
      const anatomy = state.view === "anatomy";
      const part =
        state.scene === 2 ? "bcr" : state.scene === 3 ? "peptide" : "tcr";
      const target = anatomy
        ? focus === "priming"
          ? "priming"
          : focus === "tcell" || focus === "tcr"
            ? "tcell"
            : focus === "bcell" || focus === "bcr"
              ? "bcell"
              : "location"
        : ["capture", "recognition"].includes(focus)
          ? part
          : focus || part;
      return (
        <Detail
          view={anatomy ? "anatomy" : "mechanism"}
          step={state.scene}
          inspect={inspect}
          focus={target}
        />
      );
    }
  }
}

function Stage(props: DrawingProps & { play: number }) {
  const { visual, focus, play, highlight, catalog, layout } = props;
  return (
    <Viewport
      visual={visual}
      dense={props.links.length > labelledLimit}
      layout={layout}
      focus={focus}
      play={play}
      highlight={highlight}
      label={catalog[highlight]?.title}
      inspect={props.inspect}
      hover={props.hover}
    >
      <Illustration key={play} {...props} />
    </Viewport>
  );
}

const directions = [
  ["left", ArrowLeft, 1, 0],
  ["up", ArrowUp, 0, 1],
  ["down", ArrowDown, 0, -1],
  ["right", ArrowRight, -1, 0],
] as const;

// Find the drawing of a topic in any view. Scenes name their parts in data,
// in the order in which they are drawn.
function drawnTopic(art: Element, visual: Visual, id: string) {
  const [selector, index] =
    visual.kind === "mechanism"
      ? [
          ".mech-target",
          visual.mechanism.actors.findIndex(([topic]) => topic === id),
        ]
      : [`:is([data-inspect="${id}"], [data-concept="${id}"])`, 0];
  return art.querySelectorAll(selector)[index];
}

function Viewport({
  dense,
  visual,
  layout,
  focus,
  play,
  highlight,
  label,
  inspect,
  hover,
  children,
}: {
  dense: boolean;
  visual: Visual;
  layout: Layout;
  focus: string;
  play: number;
  highlight: string;
  label: string | undefined;
  inspect: CanvasProps["inspect"];
  hover: CanvasProps["hover"];
  children: ReactNode;
}) {
  const rate = usePlaybackRate();
  const overview = visual.kind === "all";
  const automatic =
    !dense && !overview && (visual.kind !== "linked" || !!focus);
  const max = overview ? 500 : 300;
  const { viewport, diagram, camera, zoom, scale, pan, finish } =
    useDiagramZoom(
      automatic ? (visual.kind === "detail" ? 103 : 110) : 100,
      max,
    );
  const appliedRate = useRef(1);
  useLayoutEffect(() => {
    if (rate === 1 && appliedRate.current === 1) return;
    appliedRate.current = rate;
    applyRate(diagram.current, rate, true);
  }, [diagram, rate, play]);
  const [panning, setPanning] = useState(false);
  const zoomed = !!camera && camera.zoom > 100;
  // Pinching back to fit leaves the direction controls, too.
  if (!zoomed && panning) setPanning(false);
  const panMode = zoomed && panning;
  function step(x: number, y: number) {
    if (!zoomed) return;
    const box = viewport.current!;
    pan(
      camera.x + (x * box.clientWidth) / 4,
      camera.y + (y * box.clientHeight) / 4,
    );
  }
  function panWithKeys(event: KeyboardEvent<HTMLButtonElement>) {
    if (
      !zoomed ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    const direction = directions.find(
      ([name]) => event.key.toLowerCase() === "arrow" + name,
    );
    if (!direction) return;
    event.preventDefault();
    step(direction[2], direction[3]);
  }
  const [connection, setConnection] = useState("");
  function previewConnection(target: Element) {
    setConnection(
      target.closest("[data-connection]")?.getAttribute("data-connection") ??
        "",
    );
  }
  const mapLabel = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const tag = mapLabel.current;
    const box = viewport.current;
    const node =
      overview &&
      highlight &&
      diagram.current?.querySelector(
        `[data-inspect="${CSS.escape(highlight)}"] > circle`,
      );
    if (!tag || !box || !node) return;
    const anchor = node;
    const place = () => {
      if (diagram.current?.hasAttribute("data-moving")) return;
      const bounds = box.getBoundingClientRect();
      const rect = anchor.getBoundingClientRect();
      const x = rect.left - bounds.left + (rect.width - tag.offsetWidth) / 2;
      const top = rect.top - bounds.top - tag.offsetHeight - 8;
      const y = top < 6 ? rect.bottom - bounds.top + 8 : top;
      tag.style.left =
        Math.max(6, Math.min(x, bounds.width - tag.offsetWidth - 6)) + "px";
      tag.style.top =
        Math.max(6, Math.min(y, bounds.height - tag.offsetHeight - 6)) + "px";
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(box);
    box.addEventListener("transitionend", place);
    return () => {
      observer.disconnect();
      box.removeEventListener("transitionend", place);
    };
  }, [overview, highlight, camera, viewport, diagram, play]);
  // Pointing at a topic in the list beside a diagram lights it here, too.
  useLayoutEffect(() => {
    if (overview || !highlight || !diagram.current) return;
    const mark = drawnTopic(diagram.current, visual, highlight);
    mark?.setAttribute("data-lit", "true");
    return () => mark?.removeAttribute("data-lit");
  }, [overview, highlight, visual, diagram, play]);
  const [ping, setPing] = useState<{
    x: number;
    y: number;
    sequence: number;
  } | null>(null);
  const press = useRef<{
    pointerId: number;
    x: number;
    y: number;
    origin: typeof camera;
  } | null>(null);
  const moved = useRef(false);
  const preview = useRef(0);
  useEffect(() => () => clearTimeout(preview.current), []);
  useEffect(() => {
    if (!overview) return;
    const box = viewport.current!;
    function choose(event: MouseEvent) {
      // Older Safari sends a plain mouse event for a tap.
      const touch =
        event instanceof globalThis.PointerEvent
          ? event.pointerType === "touch"
          : matchMedia("(pointer: coarse)").matches;
      const id = topicAt(box, layout, event.clientX, event.clientY, touch);
      if (id) inspect(id);
    }
    box.addEventListener("click", choose);
    return () => box.removeEventListener("click", choose);
  }, [overview, viewport, layout, inspect]);
  useLayoutEffect(() => {
    if (!overview || !zoomed) return;
    const box = viewport.current!;
    // After a pan the browser may suppress the compatibility click. Commit
    // a stationary tap on release and cancel that click to avoid opening twice.
    function release(event: TouchEvent) {
      if (!event.cancelable || event.touches.length || moved.current) return;
      const touch = event.changedTouches[0];
      if (!touch || event.changedTouches.length !== 1) return;
      const id =
        box.contains(touch.target as Node) &&
        topicAt(box, layout, touch.clientX, touch.clientY, true);
      if (!id) return;
      event.preventDefault();
      inspect(id);
    }
    box.addEventListener("touchend", release, { passive: false });
    return () => box.removeEventListener("touchend", release);
  }, [overview, zoomed, viewport, layout, inspect]);
  function move(e: PointerEvent<HTMLDivElement>) {
    const start = press.current;
    if (start?.pointerId !== e.pointerId) return;
    if (!(e.buttons & 1)) return stop(e);
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!moved.current) {
      if (Math.hypot(dx, dy) < 5) return;
      clearTimeout(preview.current);
      if (overview && highlight) hover("");
      // A swipe at fit cancels the preview but stays native.
      if (!start.origin) {
        press.current = null;
        return;
      }
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (start.origin) pan(start.origin.x + dx, start.origin.y + dy, true);
  }
  function stop(e: PointerEvent<HTMLDivElement>) {
    if (press.current?.pointerId !== e.pointerId) return;
    clearTimeout(preview.current);
    press.current = null;
    finish();
  }
  function lift(e: PointerEvent<HTMLDivElement>) {
    stop(e);
    if (overview && e.pointerType === "touch") hover("");
  }
  return (
    <>
      <div
        ref={viewport}
        data-view={visual.kind}
        className={zoomed ? "viewport zoomed" : "viewport"}
        onPointerOver={
          dense
            ? (event) => previewConnection(event.target as Element)
            : undefined
        }
        onPointerLeave={dense ? () => setConnection("") : undefined}
        onBlur={dense ? () => setConnection("") : undefined}
        onFocus={(event) => {
          if (dense) previewConnection(event.target);
          // A transformed SVG can extend past the non-scrollable top and left
          // edges. Keep keyboard navigation in the same camera as dragging.
          if (!zoomed || !event.target.matches(":focus-visible")) return;
          const box = event.currentTarget.getBoundingClientRect();
          const item = event.target.getBoundingClientRect();
          if (
            item.left < box.left ||
            item.right > box.right ||
            item.top < box.top ||
            item.bottom > box.bottom
          )
            pan(
              camera.x + (box.left + box.right - item.left - item.right) / 2,
              camera.y + (box.top + box.bottom - item.top - item.bottom) / 2,
            );
        }}
        onClickCapture={(e) => {
          if (e.detail && moved.current) {
            e.stopPropagation();
            return;
          }
          if (
            !e.detail ||
            !window.matchMedia("(prefers-reduced-motion: no-preference)")
              .matches ||
            !(e.target as Element).closest("[role=button], [data-inspect]")
          )
            return;
          const { left, top } = e.currentTarget.getBoundingClientRect();
          setPing((previous) => ({
            x: e.clientX - left,
            y: e.clientY - top,
            sequence: (previous?.sequence ?? 0) + 1,
          }));
        }}
        onPointerDown={(e) => {
          // A quick tap selects on release. Only a stationary press needs
          // to measure and highlight a topic before the finger lifts.
          clearTimeout(preview.current);
          if (overview && e.pointerType === "touch") {
            if (e.isPrimary) {
              const { currentTarget, clientX, clientY } = e;
              preview.current = window.setTimeout(() => {
                hover(
                  topicAt(currentTarget, layout, clientX, clientY, true) ?? "",
                );
              }, 180);
            } else hover("");
          }
          moved.current = !e.isPrimary;
          if (!e.isPrimary) {
            if (press.current) finish();
            press.current = null;
            return;
          }
          if (e.button !== 0) return;
          // A wheel gesture can still be waiting for its last frame.
          const latest = finish();
          const origin = latest && latest.zoom > 100 ? latest : undefined;
          if (origin || (overview && e.pointerType === "touch"))
            press.current = {
              pointerId: e.pointerId,
              x: e.clientX,
              y: e.clientY,
              origin,
            };
        }}
        onPointerMove={move}
        onPointerUp={lift}
        onPointerCancel={lift}
        onLostPointerCapture={(e) => {
          if (e.target === e.currentTarget) stop(e);
        }}
      >
        <div
          ref={diagram}
          onAnimationStart={
            rate === 1
              ? undefined
              : (event) => applyRate(event.target as Element, rate, false)
          }
          className="diagram"
          data-topic={focus || undefined}
          data-closeup={automatic && !camera}
          data-show-phrases={(dense && zoom >= 150) || undefined}
          data-zoom={
            // Larger steps show more names. See the map rules in explore.css.
            overview && zoom >= 200
              ? zoom >= 450
                ? 4
                : zoom >= 350
                  ? 3
                  : 2
              : undefined
          }
        >
          {children}
        </div>
        {dense && connection && (
          <span
            aria-hidden="true"
            className="wn-preview pointer-events-none absolute bottom-1 max-w-[94%] rounded-lg border border-primary bg-card px-3 py-1.5 text-center text-sm font-semibold shadow-lg"
          >
            {connection}
          </span>
        )}
        {overview && highlight && label && (
          <span
            ref={mapLabel}
            aria-hidden="true"
            className="map-label pointer-events-none absolute max-w-[calc(100%-12px)] rounded-lg border border-primary bg-card px-3 py-1.5 text-center text-sm font-semibold wrap-anywhere shadow-lg"
          >
            {label}
          </span>
        )}
        {ping && (
          <span
            key={ping.sequence}
            aria-hidden="true"
            className="ping"
            onAnimationEnd={() => setPing(null)}
            style={{ left: ping.x, top: ping.y }}
          />
        )}
      </div>
      <fieldset
        aria-label="Diagram zoom and pan"
        className="zoom box flex items-center rounded-lg border border-solid border-border bg-card p-1"
      >
        {/* On a phone these appear over the drawing once it is magnified. */}
        <div className="zoom-more" data-zoomed={zoomed}>
          <Button
            variant="control"
            onKeyDown={panWithKeys}
            className="aria-pressed:bg-selected aria-pressed:text-primary"
            aria-label="Pan controls"
            aria-pressed={panMode}
            title={panMode ? "Show zoom controls" : "Pan controls"}
            disabled={!zoomed}
            onClick={() => setPanning(!panMode)}
          >
            <Move />
          </Button>
          {panMode ? (
            directions.map(([name, Icon, x, y]) => (
              <Button
                key={name}
                variant="control"
                onKeyDown={panWithKeys}
                title={"Pan " + name}
                aria-label={"Pan " + name}
                onClick={() => step(x, y)}
              >
                <Icon />
              </Button>
            ))
          ) : (
            <>
              <Button
                variant="control"
                onKeyDown={panWithKeys}
                aria-label="Fit view"
                title="Fit view"
                onClick={() => scale(100)}
              >
                <Frame />
              </Button>
              <Button
                variant="control"
                onKeyDown={panWithKeys}
                title="Zoom out"
                aria-label="Zoom out"
                disabled={zoom <= 75}
                onClick={() =>
                  scale(Math.max(75, Math.ceil(zoom / 25) * 25 - 25))
                }
              >
                <Minus />
              </Button>
              <Button
                variant="control"
                onKeyDown={panWithKeys}
                className="zoom-level w-11 text-caption font-[550]"
                aria-label={`Reset zoom, ${zoom}%`}
                title="Reset zoom"
                onClick={() => scale(100)}
              >
                {`${zoom}%`}
              </Button>
            </>
          )}
        </div>
        <Button
          variant="control"
          onKeyDown={panWithKeys}
          className="zoom-in"
          aria-label="Zoom in"
          title="Zoom in"
          disabled={zoom >= max}
          onClick={() => scale(Math.min(max, Math.floor(zoom / 25) * 25 + 25))}
        >
          <Plus />
        </Button>
      </fieldset>
    </>
  );
}
