import type { Entry } from "@repo/knowledge-base";
import { edges } from "@repo/knowledge-base/network";
import { type KeyboardEvent, useState } from "react";

import { Button } from "@/components/ui/button";

import { requiredItem } from "./catalog";
import { Dialog } from "./Controls";
import { labelledLimit, type Neighbours } from "./neighbourhood";
import { shortTitle, wrap } from "./topic-label";
import { glyphColour, NetworkGlyph } from "./TopicGlyph";

type NetworkProps = {
  links: Neighbours;
  highlightLesson: boolean;
  focus: string;
  catalog: Record<string, Entry>;
  inspect: (id: string) => void;
  showEdge: (index: number) => void;
};

function control(label: string, action: () => void) {
  return {
    role: "button",
    "aria-label": label,
    tabIndex: 0,
    onClick: action,
    onKeyDown: (event: KeyboardEvent<SVGGElement>) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        action();
      }
    },
  };
}

type Point = { x: number; y: number };
const centre = { x: 420, y: 244 };
// Keep the incoming relationship in the same slot for dense topics.
// Leave room for two lines of topic text below each neighbouring glyph.
function slot(i: number, count: number): Point {
  const x = i % 2 === 0 ? 124 : 716;
  if (count < 3) return { x, y: 244 };
  if (count === 3 && i === 1) return { x, y: 244 };
  if (count < 5 || (count === 5 && i % 2)) return { x, y: i < 2 ? 124 : 363 };
  return { x, y: i < 2 ? 264 : i < 4 ? 90 : 428 };
}

// A narrow screen shows the same drawing in two rows, with the centre between
// them. Text keeps a readable size and the names never meet the links.
// web-network.css moves each node to the place named here.
const middle = { x: 420, y: 280 };
const compact = {
  tl: { x: 201, y: 108 },
  tc: { x: 420, y: 108 },
  tr: { x: 639, y: 108 },
  bl: { x: 201, y: 452 },
  bc: { x: 420, y: 452 },
  br: { x: 639, y: 452 },
} as const;
type Place = keyof typeof compact;
const arrangements: Record<number, readonly Place[]> = {
  1: ["tc"],
  2: ["tc", "bc"],
  3: ["tl", "tr", "bc"],
  4: ["tl", "tr", "bl", "br"],
  5: ["tl", "tr", "bl", "br", "bc"],
  6: ["tl", "tr", "tc", "bc", "bl", "br"],
};
function place(i: number, count: number): Place {
  return arrangements[count]?.[i] ?? "tc";
}

type Emphasis = "Previous" | "Lesson" | undefined;
function accent(emphasis: Emphasis) {
  return emphasis === "Previous" ? "#ffce87" : "#62efe2";
}

type Stroke = {
  d: string;
  end: readonly [number, number];
  // Direction of travel at the arrowhead, in degrees.
  angle: number;
  label: Point;
};

function wideStroke(neighbour: Point, outgoing: boolean, rows: number): Stroke {
  const dx = neighbour.x - centre.x,
    dy = neighbour.y - centre.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  const unitX = dx / length,
    unitY = dy / length;
  const near = [centre.x + unitX * 84, centre.y + unitY * 84] as const;
  const far = [neighbour.x - unitX * 59, neighbour.y - unitY * 59] as const;
  const [start, end] = outgoing ? [near, far] : [far, near];
  // Centre the phrase in the visible stroke, leaving room at either end for
  // the arrowhead. A sloping link passes the neighbour's name on one side and
  // the centre's on the other, so its phrase sits between them.
  const position =
    Math.abs(dy) < 40
      ? (length + 84 - 59) / (length * 2)
      : dy > 0 && rows > 1
        ? 0.44
        : 0.47;
  return {
    d: "M" + start.join(" ") + "L" + end.join(" "),
    end,
    angle: (Math.atan2(dy, dx) * 180) / Math.PI + (outgoing ? 0 : 180),
    label: { x: centre.x + dx * position, y: centre.y + dy * position },
  };
}

// Leave the neighbour vertically, pass the phrase, then turn into the side of
// the centre. Three phrases then fit in one row.
function compactStroke(at: Place, outgoing: boolean): Stroke {
  const { x } = compact[at];
  const side = Math.sign(x - middle.x);
  const up = at.startsWith("t") ? -1 : 1;
  const outer = middle.y + up * 137;
  const inner =
    side === 0
      ? ([middle.x, middle.y + up * 53] as const)
      : ([middle.x + side * 44, middle.y + up * 34] as const);
  const bend = side === 0 ? "" : `V${middle.y + up * 66}`;
  const turn = `Q${x} ${middle.y + up * 40} ${x - side * 34} ${middle.y + up * 38}`;
  const d =
    side === 0
      ? outgoing
        ? `M${inner.join(" ")}V${outer}`
        : `M${x} ${outer}V${inner[1]}`
      : outgoing
        ? `M${inner.join(" ")}L${x - side * 34} ${middle.y + up * 38}Q${x} ${middle.y + up * 40} ${x} ${middle.y + up * 66}V${outer}`
        : `M${x} ${outer}${bend}${turn}L${inner.join(" ")}`;
  return {
    d,
    end: outgoing ? [x, outer] : inner,
    angle:
      outgoing || side === 0 ? up * (outgoing ? 90 : -90) : side > 0 ? 180 : 0,
    label: { x, y: middle.y + up * 94 },
  };
}

function Phrase({
  stroke: { d, end, angle, label },
  className,
  text,
  limit,
  size,
  emphasis,
}: {
  stroke: Stroke;
  className: string;
  text: string;
  limit: number;
  size: number;
  emphasis: Emphasis;
}) {
  const lines = wrap(text, limit);
  const step = size + 2;
  const half = (lines.length * step) / 2 + 5;
  const width = Math.max(...lines.map((line) => line.length)) * size * 0.56;
  return (
    <g className={className}>
      <path d={d} stroke="transparent" strokeWidth="38" fill="none" />
      <path
        d={d}
        className="wn-line"
        stroke="currentColor"
        strokeWidth={emphasis ? 4 : 2}
        fill="none"
        strokeOpacity={emphasis ? 1 : 0.72}
      />
      <path
        d={d}
        className="wn-signal"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
        pathLength="100"
        strokeDasharray="1 100"
      />
      <path
        d="M0 0L-14-6L-11 0L-14 6Z"
        className="wn-line"
        fill="currentColor"
        transform={`translate(${end.join(" ")}) rotate(${angle.toFixed(3)})`}
      />
      <g transform={`translate(${label.x} ${label.y})`}>
        {/* A finger needs more room than the phrase does. */}
        <rect
          className="wn-hit"
          x={-Math.max(40, width / 2 + 10)}
          y="-40"
          width={Math.max(80, width + 20)}
          height="80"
          fill="transparent"
        />
        <rect
          className="wn-phrase"
          x={-width / 2 - 9}
          y={-half}
          width={width + 18}
          height={half * 2}
          rx="14"
          fill="#122338"
          stroke="currentColor"
          strokeWidth={emphasis ? 2 : 1}
          strokeOpacity={emphasis ? 1 : 0.55}
        />
        <text fill="currentColor" fontWeight="600" fontSize={size}>
          {lines.map((line, n) => (
            <tspan
              key={n}
              x="0"
              y={size * 0.33 + (n - (lines.length - 1) / 2) * step}
            >
              {n > 0 ? " " : ""}
              {line}
            </tspan>
          ))}
        </text>
      </g>
    </g>
  );
}

// Lay out the rim in four arcs. Each arc leaves a strip outside the
// artwork for names, so no spoke has to run through a neighbour's label.
function rim(i: number, count: number) {
  const across = Math.round(count / 4);
  const left = Math.ceil((count - 2 * across) / 2);
  const right = count - 2 * across - left;
  const radius = count <= 10 ? 32 : count <= 14 ? 28 : count <= 18 ? 23 : 15;
  const side = i < left + right;
  const first = i < (side ? left : left + right + across);
  const length = side ? (first ? left : right) : across;
  const position = side ? (first ? i : i - left) : (i - left - right) % across;
  const t = length === 1 ? 0 : (2 * position) / (length - 1) - 1;
  const sign = first ? -1 : 1;
  const x = side
    ? sign * (266 - 20 * t * t)
    : t * (across <= 2 ? 152 : across <= 4 ? 198 : 236);
  const y = side
    ? t * (length <= 2 ? 76 : length <= 4 ? 104 : 122)
    : sign * (188 - 10 * t * t);
  return { x: middle.x + x, y: middle.y + y, radius, side, sign };
}

function Spoke({
  i,
  count,
  outgoing,
  emphasis,
}: {
  i: number;
  count: number;
  outgoing: boolean;
  emphasis: Emphasis;
}) {
  const { x, y, radius } = rim(i, count);
  const dx = x - middle.x,
    dy = y - middle.y;
  const length = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const start = 88,
    end = length - radius - 13;
  return (
    <g transform={`translate(420 280) rotate(${angle})`}>
      <path d={`M${start} 0H${end}`} stroke="transparent" strokeWidth="23" />
      <path
        d={`M${start} 0H${end}`}
        className="wn-line"
        stroke="currentColor"
        strokeWidth={emphasis ? 3.5 : 2}
        opacity={emphasis ? 1 : 0.65}
      />
      <path
        d="M0 0L-12 -5L-9 0L-12 5Z"
        fill="currentColor"
        transform={
          outgoing ? `translate(${end} 0)` : `translate(${start} 0) rotate(180)`
        }
      />
    </g>
  );
}

function RimName({
  label,
  i,
  count,
}: {
  label: string;
  i: number;
  count: number;
}) {
  const { side, sign, radius } = rim(i, count);
  const lines = wrap(label, 12);
  const size = count > 18 ? 13 : 15;
  const step = size + 1;
  const y = side
    ? 5 - ((lines.length - 1) * step) / 2
    : sign === 1
      ? radius + 12 + size
      : -radius - 16 - (lines.length - 1) * step;
  return (
    <text className="wn-rim-name" fontSize={size}>
      {lines.map((line, n) => (
        <tspan
          key={n}
          x={side ? sign * (radius + 68) : 0}
          y={y + n * step}
          textLength={line.length * size * 0.61 > 94 ? 94 : undefined}
          lengthAdjust="spacingAndGlyphs"
        >
          {line}
          {n < lines.length - 1 ? " " : ""}
        </tspan>
      ))}
    </text>
  );
}

function relationship(catalog: NetworkProps["catalog"], index: number) {
  const edge = edges[index]!;
  return [
    requiredItem(catalog, edge.from).title,
    edge.label,
    requiredItem(catalog, edge.to).title,
  ].join(" ");
}

function Link({
  emphasis,
  i,
  count,
  index,
  focus,
  catalog,
  showEdge,
}: Pick<NetworkProps, "focus" | "catalog" | "showEdge"> & {
  emphasis: Emphasis;
  i: number;
  count: number;
  index: number;
}) {
  const edge = edges[index]!;
  const outgoing = focus === edge.from;
  const color = emphasis ? accent(emphasis) : outgoing ? "#79efda" : "#c7afff";
  const name = relationship(catalog, index);
  return (
    <g
      {...control(name + ", connection evidence", () => showEdge(index))}
      className="wn-link"
      aria-haspopup="dialog"
      aria-description="View supporting passages and limits."
      color={color}
      data-edge={index}
    >
      {count <= labelledLimit && <title>{name}</title>}
      {count > labelledLimit ? (
        <Spoke {...{ i, count, outgoing, emphasis }} />
      ) : (
        <>
          <Phrase
            className="wn-wide"
            stroke={wideStroke(
              slot(i, count),
              outgoing,
              wrap(edge.label, 13).length,
            )}
            text={edge.label}
            limit={13}
            size={16}
            emphasis={emphasis}
          />
          <Phrase
            className="wn-compact"
            stroke={compactStroke(place(i, count), outgoing)}
            text={edge.label}
            limit={16}
            size={22}
            emphasis={emphasis}
          />
        </>
      )}
    </g>
  );
}

function Name({
  lines,
  className,
  x = 0,
  y,
  step,
  size,
}: {
  lines: string[];
  className: string;
  x?: number;
  y: number;
  step: number;
  size: number;
}) {
  return (
    <text className={className} fontSize={size}>
      {lines.map((line, n) => (
        <tspan key={n} x={x} y={y + n * step}>
          {line}
          {n < lines.length - 1 ? " " : ""}
        </tspan>
      ))}
    </text>
  );
}

// A small mark on the rim. The accessible name and the row below the network
// say the same in words.
function Mark({
  emphasis,
  radius,
}: {
  emphasis: NonNullable<Emphasis>;
  radius?: number | undefined;
}) {
  return (
    <g className="wn-badge" color={accent(emphasis)}>
      {!radius && (
        <g className="wn-wide" transform="translate(0 -55)">
          <rect
            x="-43"
            y="-12"
            width="86"
            height="24"
            rx="12"
            fill="#102037"
            stroke="currentColor"
          />
          <text y="5" fill="currentColor" fontSize="15" fontWeight="700">
            {emphasis}{" "}
          </text>
        </g>
      )}
      <g
        className={radius ? undefined : "wn-compact"}
        transform={
          radius
            ? `translate(${radius} ${-radius}) scale(.75)`
            : "translate(37 0)"
        }
      >
        <circle r="16" fill="#102037" stroke="currentColor" strokeWidth="2" />
        <path
          d={
            emphasis === "Previous"
              ? "M8 5V1Q8-3 4-3H-7M-3-7L-7-3L-3 1"
              : "M0-5Q-4-8-9-7V6Q-4 5 0 8Q4 5 9 6V-7Q4-8 0-5V8"
          }
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}

function Vertex({
  preview,
  emphasis,
  id,
  entry,
  i,
  count,
  inspect,
}: {
  preview?: string | undefined;
  emphasis?: Emphasis;
  id: string;
  entry: Entry;
  // The selected topic has no slot. It takes the centre.
  i?: number;
  count: number;
  inspect: (id: string) => void;
}) {
  const selected = i === undefined;
  const dense = count > labelledLimit;
  const point = dense && !selected ? rim(i, count) : undefined;
  const { x, y } =
    point ?? (selected ? (dense ? middle : centre) : slot(i, count));
  const at = selected ? "centre" : place(i, count);
  const r = point?.radius ?? (selected ? 72 : 42);
  const label = shortTitle(id, entry.title);
  const accessible =
    (emphasis ? emphasis + " " : "") +
    (label === entry.title ? label : label + " · " + entry.title);
  const narrow = wrap(label, dense ? 10 : 16);
  return (
    <g
      transform={`translate(${x} ${y})`}
      color={glyphColour(id, entry.kind)}
      className="wn-node"
      data-inspect={id}
      data-connection={preview}
      data-at={dense ? "rim" : at}
      aria-description={entry.kind}
      data-emphasis={emphasis}
      {...control(accessible, () => inspect(id))}
      aria-current={selected ? "true" : undefined}
      data-focus={selected ? id : undefined}
    >
      {(!dense || selected) && <title>{accessible}</title>}
      <circle
        className="wn-hit"
        r={point ? point.radius + 12 : 41}
        fill="transparent"
      />
      <g className="wn-body">
        {selected && (
          <circle className="wn-glow" r="90" fill="currentColor" opacity=".1" />
        )}
        <circle
          r={r + 6}
          fill="currentColor"
          fillOpacity=".08"
          stroke="currentColor"
          strokeOpacity={selected ? 1 : 0.5}
          className="wn-halo"
        />
        <circle
          r={r + 10}
          fill="none"
          stroke="currentColor"
          pathLength="100"
          opacity={selected ? 1 : 0.5}
          strokeDasharray={selected ? "6 19" : "0.4 2.1"}
          strokeWidth={selected ? 3 : 2}
          strokeLinecap="round"
          className="wn-track"
        />
        <g
          transform={
            dense && selected
              ? "translate(0 -20) scale(0.94)"
              : `scale(${r / 50})`
          }
        >
          <g className="wn-glyph" data-kind={entry.kind}>
            <NetworkGlyph id={id} kind={entry.kind} />
          </g>
        </g>
      </g>
      {emphasis && <Mark emphasis={emphasis} radius={point?.radius} />}
      <g fontWeight="700" fill={selected ? "currentColor" : "#f2f7ff"}>
        {dense ? (
          selected ? (
            <Name
              className="wn-hub-name"
              lines={narrow}
              y={narrow.length === 1 ? 51 : 38}
              size={19}
              step={21}
            />
          ) : (
            <RimName {...{ label, i, count }} />
          )
        ) : (
          <>
            <Name
              className="wn-wide"
              lines={wrap(label, selected ? 16 : 15)}
              y={selected ? 128 : 73}
              step={selected ? 26 : 22}
              size={selected ? 24 : 20}
            />
            {/* Above the top row and below the bottom one, away from the links.
            The centre keeps its name in the clear space beside it. */}
            <Name
              className="wn-compact"
              lines={narrow}
              x={selected ? 62 : 0}
              y={
                selected
                  ? 8 - (narrow.length - 1) * 13
                  : at.startsWith("t")
                    ? -43 - (narrow.length - 1) * 24
                    : 57
              }
              step={selected ? 27 : 24}
              size={selected ? 26 : 23}
            />
          </>
        )}
      </g>
    </g>
  );
}

export function WebNetwork({
  focus,
  catalog,
  inspect,
  showEdge,
  links: visible,
  highlightLesson,
}: NetworkProps) {
  const entry = requiredItem(catalog, focus);
  const dense = visible.length > labelledLimit;
  const [picked, pick] = useState<Neighbours[number]>();
  return (
    <>
      <svg
        className="wn"
        data-dense={dense || undefined}
        onClickCapture={
          dense
            ? (event) => {
                // On touchscreens a small unlabelled glyph needs a preview before navigation.
                if (!event.detail || !matchMedia("(hover: none)").matches)
                  return;
                const node = (event.target as Element).closest(
                  ".wn-node:not([aria-current])",
                );
                if (
                  !node ||
                  node.querySelector(".wn-rim-name")?.getClientRects().length
                )
                  return;
                event.stopPropagation();
                pick(
                  visible.find(
                    (link) => link.id === node.getAttribute("data-inspect"),
                  ),
                );
              }
            : undefined
        }
        width="100%"
        height="100%"
        viewBox="0 0 840 560"
        // Fill the height of a narrow viewport. Nothing is drawn at the sides.
        preserveAspectRatio="xMidYMid slice"
        // SVG needs an explicit group role to expose its interactive children.
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="group"
        textAnchor="middle"
        aria-label={entry.title + " network"}
      >
        <desc>
          Arrows read from the starting topic through the linking phrase to the
          arrowhead. Select a link for its evidence. Colours and symbols are
          illustrative.
        </desc>
        <g className="wn-stage">
          <Vertex
            id={focus}
            entry={entry}
            count={visible.length}
            inspect={inspect}
          />
          {/* The previous topic moves with the centre, outside the group
            that fades in around them. It always occupies the first slot. */}
          {visible[0]?.previous && (
            <Vertex
              id={visible[0].id}
              entry={requiredItem(catalog, visible[0].id)}
              preview={
                dense ? relationship(catalog, visible[0].index) : undefined
              }
              emphasis="Previous"
              i={0}
              count={visible.length}
              inspect={inspect}
            />
          )}
          <g className="wn-connections">
            {visible.map(({ index, id, previous, lesson }, i) => {
              const emphasis = previous
                ? "Previous"
                : highlightLesson &&
                    lesson &&
                    i < (visible[0]?.previous ? 3 : 2)
                  ? "Lesson"
                  : undefined;
              return (
                <g
                  key={index}
                  data-connection={
                    dense ? relationship(catalog, index) : undefined
                  }
                >
                  <Link
                    emphasis={emphasis}
                    focus={focus}
                    catalog={catalog}
                    i={i}
                    index={index}
                    count={visible.length}
                    showEdge={showEdge}
                  />
                  {!previous && (
                    <Vertex
                      emphasis={emphasis}
                      id={id}
                      entry={requiredItem(catalog, id)}
                      i={i}
                      count={visible.length}
                      inspect={inspect}
                    />
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>
      {picked && (
        <Dialog
          title={requiredItem(catalog, picked.id).title}
          close={() => pick(undefined)}
        >
          <p>{relationship(catalog, picked.index)}</p>
          <Button
            onClick={() => {
              pick(undefined);
              inspect(picked.id);
            }}
          >
            Explore topic
          </Button>
          <Button
            variant="link"
            className="mt-2 w-full"
            onClick={() => {
              pick(undefined);
              showEdge(picked.index);
            }}
          >
            Connection evidence
          </Button>
        </Dialog>
      )}
    </>
  );
}
