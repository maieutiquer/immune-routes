import { Component, type ReactNode, type RefObject } from "react";

import type { Layout } from "./graph-layout.server";
import { neighbourhood, type Neighbours } from "./neighbourhood";

function centreOf(box: DOMRect, inverse: DOMMatrix) {
  return new DOMPoint(
    box.left + box.width / 2,
    box.top + box.height / 2,
  ).matrixTransform(inverse);
}

const duration = 540;
const glide = "cubic-bezier(0.35, 0.1, 0.2, 1)";

type Path = {
  from: DOMPoint;
  to: DOMPoint;
  // Size at either end, relative to the node as it is drawn.
  grow: readonly [number, number];
  bend?: number;
  zoom?: number;
  // Bow across the direction of travel.
  sideways?: boolean;
};

// Both ends are in the new drawing's coordinate system, including when the
// old view was zoomed or panned.
function moveNode(
  node: SVGGElement,
  { from, to, grow, bend = 0, zoom = 1, sideways = false }: Path,
) {
  const frames = Array.from({ length: 9 }, (_, index) => {
    const t = index / 8;
    // A zoomed starting layout crosses later in the move. Weight the
    // curvature by the remaining camera scale to keep clearance at crossing.
    const cameraScale = zoom * (1 - t) + t;
    const offset = (bend * 4 * t * (1 - t) * zoom) / cameraScale;
    const x = from.x + (to.x - from.x) * t + (sideways ? offset : 0);
    const y = from.y + (to.y - from.y) * t + (sideways ? 0 : offset);
    const size = grow[0] + (grow[1] - grow[0]) * t;
    return { transform: `translate(${x}px, ${y}px) scale(${size})` };
  });
  return node.animate(frames, { duration, easing: glide });
}

type TransitionProps = {
  root: RefObject<HTMLElement | null>;
  layout: Layout;
  paused: boolean;
  // Empty on the full map, which has no centre. The lesson's own topic can
  // still be opened from there.
  focus: string;
  previousTopic: string | undefined;
  lessonTopics: readonly string[] | undefined;
  children: (links: Neighbours) => ReactNode;
};

type Hop = {
  focus: string;
  previousTopic: string | undefined;
  incoming: string | undefined;
};

// The browser and the atlas's Back control restore an earlier trail. Keep
// its next return point separate from the topic that just left the centre.
export class NetworkTransition extends Component<
  TransitionProps,
  Hop,
  Snapshot | null
> {
  override state: Hop = {
    focus: this.props.focus,
    previousTopic: this.props.previousTopic,
    incoming: this.props.previousTopic,
  };
  private cancel?: (() => void) | undefined;

  static getDerivedStateFromProps(
    { focus, previousTopic }: TransitionProps,
    last: Hop,
  ) {
    if (last.focus === focus && last.previousTopic === previousTopic)
      return null;
    return {
      focus,
      previousTopic,
      incoming:
        last.focus && last.previousTopic === focus ? last.focus : previousTopic,
    };
  }

  // This boundary survives the keyed diagram. Capture its live geometry
  // immediately before React replaces it, regardless of how we got here.
  override getSnapshotBeforeUpdate(last: TransitionProps) {
    const { root, focus, paused } = this.props;
    if (
      !root.current ||
      last.focus === focus ||
      paused ||
      !window.matchMedia("(prefers-reduced-motion: no-preference)").matches
    )
      return null;
    if (!last.focus) return leaveMap(root.current, this.props.layout);
    if (!focus) return leaveNetwork(root.current);
    if (this.state.incoming !== last.focus) return null;
    return leaveTopic(root.current, focus);
  }

  override componentDidUpdate(
    last: TransitionProps,
    _old: Hop,
    start?: Snapshot | null,
  ) {
    if (last.focus === this.props.focus && last.paused === this.props.paused)
      return;
    this.cancel?.();
    const root = this.props.root.current;
    this.cancel = start && root ? animate(root, start) : undefined;
  }

  override componentWillUnmount() {
    this.cancel?.();
  }

  override render() {
    const { focus, previousTopic, lessonTopics, children } = this.props;
    return children(
      focus
        ? neighbourhood(focus, this.state.incoming, lessonTopics, previousTopic)
        : [],
    );
  }
}

type Pair = {
  kind: "pair";
  box: DOMRect;
  centreBox: DOMRect;
  camera: DOMMatrix;
  backdrop: SVGGElement;
};
// The old drawing leaves the page with React's tree. Reuse it as the backdrop
// instead of copying every topic on the full map.
type Overview = {
  kind: "from-map" | "to-map";
  boxes: Map<string, DOMRect>;
  drawing: HTMLElement | SVGSVGElement;
  frame: DOMRect;
  // Layout size, before any zoom.
  size: readonly [number, number];
};
type Snapshot = Pair | Overview;

function animate(root: HTMLElement, start: Snapshot) {
  if (start.kind === "pair") return animatePair(root, start);
  return start.kind === "from-map"
    ? openTopic(root, start)
    : returnToMap(root, start);
}

function leaveTopic(root: HTMLElement, id: string): Pair | null {
  const stage = root.querySelector<SVGGElement>(".wn-stage");
  const camera = stage?.getScreenCTM();
  const selector = `.wn-node[data-inspect="${CSS.escape(id)}"]`;
  const box = stage
    ?.querySelector(selector + " .wn-halo")
    ?.getBoundingClientRect();
  const centreBox = stage
    ?.querySelector(".wn-node[aria-current] .wn-halo")
    ?.getBoundingClientRect();
  if (!stage || !camera || !box?.width || !centreBox?.width) return null;

  // Only the two live nodes move. The outgoing network is decorative and must
  // never receive focus, catch a tap or participate in the next selection.
  const backdrop = stage.cloneNode(true) as SVGGElement;
  backdrop.querySelector(selector)?.remove();
  backdrop.querySelector(".wn-node[aria-current]")?.remove();
  backdrop.setAttribute("class", "wn-exit");
  silence(backdrop);
  return { kind: "pair", box, centreBox, camera, backdrop };
}

function silence(copy: Element) {
  copy.setAttribute("aria-hidden", "true");
  for (const control of copy.querySelectorAll('[role="button"]')) {
    for (const name of [
      "tabindex",
      "role",
      "data-focus",
      "data-edge",
      "data-inspect",
    ])
      control.removeAttribute(name);
  }
}

function measure(drawing: SVGSVGElement, halo: string) {
  const boxes = new Map<string, DOMRect>();
  for (const circle of drawing.querySelectorAll(halo)) {
    const id = circle.closest<SVGGElement>("[data-inspect]")?.dataset.inspect;
    if (id) boxes.set(id, circle.getBoundingClientRect());
  }
  const { offsetWidth, offsetHeight } = drawing.parentElement!;
  return {
    boxes,
    drawing,
    frame: drawing.getBoundingClientRect(),
    size: [offsetWidth, offsetHeight] as const,
  };
}

function leaveMap(root: HTMLElement, layout: Layout): Overview | null {
  const drawing = root.querySelector<HTMLElement>(".atlas-map");
  const svg = drawing?.querySelector<SVGSVGElement>(".atlas-map-base");
  const ctm = svg?.getScreenCTM();
  if (!drawing || !ctm) return null;
  const scale = Math.hypot(ctm.a, ctm.b);
  const boxes = new Map<string, DOMRect>();
  for (const [id, { x, y, r }] of Object.entries(layout)) {
    const sx = x * ctm.a + y * ctm.c + ctm.e;
    const sy = x * ctm.b + y * ctm.d + ctm.f;
    const sr = (r + 5) * scale;
    boxes.set(id, new DOMRect(sx - sr, sy - sr, sr * 2, sr * 2));
  }
  const { offsetWidth, offsetHeight } = drawing.parentElement!;
  const start = {
    boxes,
    drawing,
    frame: drawing.getBoundingClientRect(),
    size: [offsetWidth, offsetHeight] as const,
  };
  // An early choice can catch a topic still on its way back to its place.
  for (const node of root.querySelectorAll<SVGGElement>("[data-flight]"))
    start.boxes.set(
      node.dataset.flight!,
      node.querySelector(".wn-halo")!.getBoundingClientRect(),
    );
  return { kind: "from-map", ...start };
}

function leaveNetwork(root: HTMLElement): Overview | null {
  const drawing = root.querySelector<SVGSVGElement>(".wn");
  return (
    drawing && { kind: "to-map", ...measure(drawing, ".wn-stage .wn-halo") }
  );
}

// Place an old drawing over the new one, exactly where it was on screen, and
// let it approach or recede around one point as it fades.
function fadeAway(
  { drawing, frame, size: [width, height] }: Overview,
  current: Element,
  pivot: { from: DOMRect; to: DOMRect },
) {
  const box = current.getBoundingClientRect();
  const scale = box.width / current.parentElement!.offsetWidth;
  const start = frame.width / scale / width;
  const x = (frame.left - box.left) / scale;
  const y = (frame.top - box.top) / scale;
  // Follow the moving topic without magnifying a large drawing too far.
  const zoom = Math.max(0.6, Math.min(1.8, pivot.to.width / pivot.from.width));
  const middle = (rect: DOMRect) => [
    (rect.left + rect.width / 2 - box.left) / scale,
    (rect.top + rect.height / 2 - box.top) / scale,
  ];
  const [fx = 0, fy = 0] = middle(pivot.from);
  const [tx = 0, ty = 0] = middle(pivot.to);
  Object.assign(drawing.style, {
    animation: "none",
    inset: "0 auto auto 0",
    width: width + "px",
    height: height + "px",
    transformOrigin: "0 0",
  });
  current.before(drawing);
  const animation = drawing.animate(
    [
      { opacity: 1, transform: `translate(${x}px, ${y}px) scale(${start})` },
      {
        opacity: 0,
        transform: `translate(${tx - (fx - x) * zoom}px, ${ty - (fy - y) * zoom}px) scale(${start * zoom})`,
      },
    ],
    { duration: 340, easing: "ease-out", fill: "forwards" },
  );
  animation.onfinish = () => drawing.remove();
  return () => {
    animation.cancel();
    drawing.remove();
  };
}

// The chosen topic grows from its place on the map. Its neighbours fly to
// their new places and the rest of the map falls away.
function openTopic(root: HTMLElement, start: Overview) {
  const svg = root.querySelector<SVGSVGElement>(".wn");
  const stage = svg?.querySelector<SVGGElement>(".wn-stage");
  const centre = stage?.querySelector<SVGGElement>(".wn-node[aria-current]");
  if (!svg || !stage || !centre) return;
  // Suppress the normal camera entrance before measuring the destination.
  svg.style.animation = "none";
  stage.style.animation = "none";
  const inverse = svg.getScreenCTM()?.inverse();
  const target = centre.querySelector(".wn-halo")?.getBoundingClientRect();
  const origin = start.boxes.get(centre.dataset.inspect ?? "");
  if (!inverse || !target?.width || !origin?.width) return;

  const moves: Animation[] = [];
  // Measure every destination before the first node starts to move.
  const nodes = Array.from(
    stage.querySelectorAll<SVGGElement>(".wn-node"),
    (node) => ({
      node,
      id: node.dataset.inspect ?? "",
      to: node.querySelector(".wn-halo")!.getBoundingClientRect(),
    }),
  );
  for (const { node, id, to } of nodes) {
    const from = start.boxes.get(id);
    if (!from?.width || !to.width) continue;
    start.drawing
      .querySelector(`.map-node[data-inspect="${CSS.escape(id)}"]`)
      ?.remove();
    moves.push(
      moveNode(node, {
        from: centreOf(from, inverse),
        to: centreOf(to, inverse),
        grow: [from.width / to.width, 1],
      }),
    );
  }
  for (const link of stage.querySelectorAll(".wn-link"))
    moves.push(
      link.animate(
        [
          { opacity: 0, pointerEvents: "none" },
          { opacity: 1, pointerEvents: "auto" },
        ],
        { delay: 260, duration: 280, easing: "ease-out", fill: "backwards" },
      ),
    );
  start.drawing.setAttribute("class", "atlas-map map-exit");
  start.drawing.setAttribute("aria-hidden", "true");
  start.drawing.querySelector('[role="img"]')?.removeAttribute("role");
  for (const node of start.drawing.querySelectorAll("[data-inspect]"))
    node.removeAttribute("data-inspect");
  const clear = fadeAway(start, svg, { from: origin, to: target });
  return () => {
    clear();
    for (const move of moves) move.cancel();
  };
}

// The way back. The large nodes shrink to their places over the arriving map,
// which can then fade in as a single layer.
function returnToMap(root: HTMLElement, start: Overview) {
  const map = root.querySelector<HTMLElement>(".atlas-map:not(.map-exit)");
  const base = map?.querySelector<SVGSVGElement>(".atlas-map-base");
  const old = start.drawing;
  const centre = old.querySelector<SVGGElement>(
    ".wn-stage .wn-node[aria-current]",
  );
  const id = centre?.dataset.inspect ?? "";
  const origin = start.boxes.get(id);
  if (!map || !base || !centre || !origin?.width) return;
  map.style.animation = "none";
  const inverse = base.getScreenCTM()?.inverse();
  const place = (topic: string) =>
    map.querySelector<SVGGElement>(
      `.map-node[data-inspect="${CSS.escape(topic)}"]`,
    );
  const destination = place(id)
    ?.querySelector(".map-halo")
    ?.getBoundingClientRect();
  if (!inverse || !destination?.width) return;

  const flight = base.cloneNode(false) as SVGSVGElement;
  flight.style.animation = "none";
  flight.setAttribute("class", "wn map-flight");
  flight.removeAttribute("role");
  flight.removeAttribute("aria-label");
  const pairs = Array.from(
    old.querySelectorAll<SVGGElement>(".wn-stage .wn-node"),
    (node) => {
      const topic = node.dataset.inspect ?? "";
      const spot = place(topic);
      node.dataset.flight = topic;
      return {
        node,
        spot,
        from: start.boxes.get(topic),
        to: spot?.querySelector(".map-halo")?.getBoundingClientRect(),
      };
    },
  );
  flight.append(...pairs.map(({ node }) => node));
  silence(flight);
  map.after(flight);
  const moves: Animation[] = [];
  const naturals = pairs.map(({ node }) =>
    node.querySelector(".wn-halo")!.getBoundingClientRect(),
  );
  for (const [i, { node, spot, from, to }] of pairs.entries()) {
    const width = naturals[i]!.width;
    if (!spot || !from?.width || !to?.width || !width) {
      node.remove();
      continue;
    }
    spot.style.opacity = "0";
    moves.push(
      moveNode(node, {
        from: centreOf(from, inverse),
        to: centreOf(to, inverse),
        grow: [from.width / width, to.width / width],
      }),
    );
  }
  silence(old);
  // A live network sets the size of its stage on a phone. This one has left.
  old.removeAttribute("role");
  old.setAttribute("class", "wn wn-exit");
  const clear = fadeAway(start, map, { from: origin, to: destination });
  const arrive = map.animate([{ opacity: 0 }, { opacity: 1 }], {
    delay: 120,
    duration: duration - 120,
    easing: "ease-out",
    fill: "backwards",
  });
  function settle() {
    flight.remove();
    for (const { spot } of pairs) spot?.style.removeProperty("opacity");
  }
  const last = moves[0];
  if (last) last.onfinish = settle;
  return () => {
    clear();
    arrive.cancel();
    for (const move of moves) move.cancel();
    settle();
  };
}

function animatePair(root: HTMLElement, start: Pair) {
  const svg = root.querySelector<SVGSVGElement>(".wn");
  const stage = svg?.querySelector<SVGGElement>(".wn-stage");
  const node = stage?.querySelector<SVGGElement>(".wn-node[aria-current]");
  const previous = stage?.querySelector<SVGGElement>(
    '.wn-node[data-emphasis="Previous"]',
  );
  if (!svg || !stage || !node || !previous) return;

  // Suppress the normal camera entrance before measuring the destination.
  svg.style.animation = "none";
  stage.style.animation = "none";
  const inverse = svg.getScreenCTM()?.inverse();
  const target = node.querySelector(".wn-halo")?.getBoundingClientRect();
  const previousTarget = previous
    .querySelector(".wn-halo")
    ?.getBoundingClientRect();
  if (!inverse || !target?.width || !previousTarget?.width) return;

  const { backdrop, box, centreBox, camera } = start;
  backdrop.style.transform = inverse.multiply(camera).toString();
  stage.before(backdrop);
  const exit = backdrop.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 180,
    easing: "ease-out",
    fill: "forwards",
  });
  exit.onfinish = () => backdrop.remove();

  const from = centreOf(box, inverse);
  const to = centreOf(target, inverse);
  const old = centreOf(centreBox, inverse);
  const slot = centreOf(previousTarget, inverse);
  const zoom = centreBox.width / target.width;
  // When the two topics trade sides, bow their paths apart. Otherwise
  // both can travel directly to their destinations without crossing. On a
  // phone a neighbour can sit straight above the centre, so bow sideways.
  const upright = Math.abs(from.x - old.x) < 60 && Math.abs(to.x - slot.x) < 60;
  const [near, far, across, along] = upright
    ? [from.y - old.y, to.y - slot.y, from.x - old.x, to.x - slot.x]
    : [from.x - old.x, to.x - slot.x, from.y - old.y, to.y - slot.y];
  const swap = near * far < 0;
  // Compare the two layouts in unzoomed diagram units.
  const separation = (across / zoom + along) / 2;
  const clearance = 210;
  const arc = swap
    ? ((separation < 0 ? -1 : 1) *
        Math.max(0, clearance - Math.abs(separation))) /
      2
    : 0;
  const move = moveNode(node, {
    from,
    to,
    grow: [box.width / target.width, 1],
    bend: arc,
    zoom,
    sideways: upright,
  });
  const retreat = moveNode(previous, {
    from: old,
    to: slot,
    grow: [centreBox.width / previousTarget.width, 1],
    bend: -arc,
    zoom,
    sideways: upright,
  });
  const badge = previous
    .querySelector(".wn-badge")
    ?.animate([{ opacity: 0 }, { opacity: 1 }], {
      delay: 325,
      duration: 180,
      fill: "backwards",
    });
  const enter = stage.querySelector(".wn-connections")?.animate(
    [
      { opacity: 0, pointerEvents: "none" },
      { opacity: 1, pointerEvents: "auto" },
    ],
    { delay: 145, duration: 300, easing: "ease-out", fill: "backwards" },
  );

  // A pause or another selection should settle the live diagram immediately.
  return () => {
    exit.cancel();
    backdrop.remove();
    move.cancel();
    retreat.cancel();
    badge?.cancel();
    enter?.cancel();
  };
}
