import { type Entry, normalizeLabel } from "@repo/knowledge-base/model";
import { edges } from "@repo/knowledge-base/network";
import { ArrowRight, CornerUpLeft, Search } from "lucide-react";
import {
  memo,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import { requiredItem } from "./catalog";
import { SearchStatus, SkipLink } from "./Controls";
import type { Layout } from "./graph-layout.server";
import { discovery } from "./learning";
import type { Progress } from "./progress";
import { NetworkGlyph, TopicGlyph } from "./TopicGlyph";
import { VisitLabel, VisitMark } from "./VisitMark";

type MapProps = {
  catalog: Record<string, Entry>;
  inspect: (id: string) => void;
  highlight: string;
  hover: (id: string) => void;
};

const degrees = new Map<string, number>();
for (const { from, to } of edges)
  for (const id of [from, to]) degrees.set(id, (degrees.get(id) ?? 0) + 1);
const degree = (id: string) => degrees.get(id) ?? 0;

function tint(kind: string) {
  if (kind === "Cell") return "#58e3cf";
  if (["Organ", "Tissue", "Location"].includes(kind)) return "#ffbd72";
  if (["Receptor", "Molecule", "Complex", "Structure"].includes(kind))
    return "#c89cff";
  return "#80bcff";
}

// The topic a reader means. A mouse opens the drawing it hovers over. A finger
// covers small neighbours and aims at a name, so its letters come first.
export function topicAt(
  map: Element,
  layout: Layout,
  x: number,
  y: number,
  touch: boolean,
) {
  const diagram =
    map.querySelector<HTMLElement>(".diagram") ??
    map.closest<HTMLElement>(".diagram");
  const zoom = Number(diagram?.dataset.zoom ?? 1);
  const selector =
    zoom >= 3
      ? "[data-name] tspan"
      : zoom === 2
        ? '[data-name]:is([data-level="1"], [data-level="2"]) tspan'
        : '[data-name][data-level="1"] tspan';
  const named = Array.from(map.querySelectorAll(selector)).find((line) => {
    const box = line.getBoundingClientRect();
    return (
      box.width > 0 &&
      x >= box.left &&
      x <= box.right &&
      y >= box.top &&
      y <= box.bottom
    );
  });
  const name = named?.closest<SVGElement>("[data-name]")?.dataset.name;
  if (touch && name) return name;
  const svg = map.querySelector<SVGSVGElement>(
    ".atlas-map:not(.map-exit) .atlas-map-base",
  );
  const ctm = svg?.getScreenCTM();
  if (!ctm) return name;
  const scale = Math.hypot(ctm.a, ctm.b);
  let best: string | undefined;
  let shortest = touch ? 22 : 6;
  for (const [id, { x: nx, y: ny, r }] of Object.entries(layout)) {
    const sx = nx * ctm.a + ny * ctm.c + ctm.e;
    const sy = nx * ctm.b + ny * ctm.d + ctm.f;
    const distance = Math.hypot(sx - x, sy - y) - (r + 5) * scale;
    if (distance <= shortest) {
      shortest = distance;
      best = id;
    }
  }
  // Half of the ring lies outside its radius and still belongs to the drawing.
  return shortest > 2 && name ? name : best;
}

type Place = Layout[string];

const MapNode = memo(function MapNode({
  id,
  kind,
  place: { x, y, r, name },
  status,
  active,
  linked,
  hover,
}: {
  id: string;
  kind: string;
  place: Place;
  status: ReturnType<typeof discovery>;
  active: boolean;
  linked: boolean;
  hover: (id: string) => void;
}) {
  return (
    <g
      transform={`translate(${x} ${y})`}
      data-inspect={id}
      data-hub={name?.level === 1 || undefined}
      data-active={active || undefined}
      data-linked={linked || undefined}
      aria-hidden="true"
      className="map-node"
      onMouseEnter={(event) => {
        if (!event.buttons) hover(id);
      }}
      onMouseLeave={() => hover("")}
    >
      {/* The ring follows the legend. The drawing inside has its own colours. */}
      <circle className="map-halo" r={r + 5} stroke={tint(kind)} />
      <g
        className="map-glyph"
        data-kind={kind}
        transform={`scale(${(r + 1) / 50})`}
      >
        <NetworkGlyph id={id} kind={kind} small />
      </g>
      <VisitMark
        status={status}
        x={-(r + 4) * 0.7}
        y={-(r + 4) * 0.7}
        size={status === "Unvisited" ? (r > 12 ? 12 : 9) : r > 12 ? 17 : 13}
      />
    </g>
  );
});

// One path. No single link on the full map can be chosen.
const MapLinks = memo(function MapLinks({ layout }: { layout: Layout }) {
  const d = edges.map(({ from, to }) => {
    const a = requiredItem(layout, from),
      b = requiredItem(layout, to);
    return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  });
  return <path className="map-links" d={d.join("")} aria-hidden="true" />;
});

// Light the links of one topic, outwards from it in both directions. The
// arrowheads and phrases wait in its own network.
function LitLinks({ layout, id }: { layout: Layout; id: string }) {
  const { x, y } = requiredItem(layout, id);
  return (
    <g className="map-lit" transform={`translate(${x} ${y})`}>
      {edges.map(({ from, to }, i) => {
        if (from !== id && to !== id) return null;
        const other = requiredItem(layout, from === id ? to : from);
        return <line key={i} x2={other.x - x} y2={other.y - y} />;
      })}
    </g>
  );
}

const MapNames = memo(function MapNames({ layout }: { layout: Layout }) {
  return Object.entries(layout).map(([id, { x, y, r, name }]) => {
    if (!name) return null;
    const { lines, side, level } = name;
    const reach = r + 6;
    const beside = side === "right" ? 1 : side === "left" ? -1 : 0;
    const rows = lines.length - 1;
    // Offsets in em keep the text at its node when its size changes.
    const first =
      side === "below"
        ? 0.85
        : side === "above"
          ? -rows - 0.15
          : 0.35 - rows / 2;
    return (
      <text
        key={id}
        data-name={id}
        data-level={level}
        data-side={side}
        transform={`translate(${x + beside * reach} ${y + (side === "below" ? reach : side === "above" ? -reach : 0)})`}
      >
        {lines.map((line, n) => (
          <tspan key={n} x="0" dy={(n ? 1 : first) + "em"}>
            {line}
          </tspan>
        ))}
      </text>
    );
  });
});

export function AtlasMap({
  progress,
  catalog,
  layout,
  highlight,
  hover,
}: Omit<MapProps, "inspect"> & { layout: Layout; progress: Progress | null }) {
  const adjacent = new Set<string>();
  if (highlight)
    for (const { from, to } of edges)
      if (from === highlight || to === highlight) adjacent.add(from).add(to);
  const lit = Object.hasOwn(layout, highlight);
  const [hubs, rest] = useMemo(() => {
    const featured: [string, Entry][] = [];
    const others: [string, Entry][] = [];
    for (const item of Object.entries(catalog)) {
      if (requiredItem(layout, item[0]).name?.level === 1) featured.push(item);
      else others.push(item);
    }
    return [featured, others] as const;
  }, [catalog, layout]);
  const renderNode = ([id, { kind }]: [string, Entry]) => (
    <MapNode
      key={id}
      id={id}
      kind={kind}
      place={requiredItem(layout, id)}
      status={discovery(id, progress)}
      active={highlight === id}
      linked={lit && adjacent.has(id) && highlight !== id}
      hover={hover}
    />
  );
  return (
    <div className="atlas-map" data-tracing={lit || undefined}>
      {/* Keep the 280 edges and non-hub nodes in a still SVG layer so idle hub
          motion never repaints the entire map. */}
      <svg
        className="atlas-map-base"
        role="img"
        aria-label="All immune connections"
        viewBox="0 0 840 560"
        width="100%"
        height="100%"
      >
        <desc>
          Each line connects two related topics. Choose a topic to see named
          relationships and sources. Positions are schematic. Use the directory
          for keyboard access to every topic.
        </desc>
        <MapLinks layout={layout} />
        {lit && <LitLinks key={highlight} layout={layout} id={highlight} />}
        {rest.map(renderNode)}
      </svg>
      <svg
        className="atlas-map-live"
        aria-hidden="true"
        viewBox="0 0 840 560"
        width="100%"
        height="100%"
      >
        {/* A quiet shimmer behind the named hubs. It says nothing about them. */}
        <g className="map-twinkles">
          {hubs.map(([id]) => {
            const { x, y, r } = requiredItem(layout, id);
            return <circle key={id} cx={x} cy={y} r={r + 11} fill="#58e3cf" />;
          })}
        </g>
        {hubs.map(renderNode)}
      </svg>
      <svg
        className="atlas-map-names"
        aria-hidden="true"
        viewBox="0 0 840 560"
        width="100%"
        height="100%"
      >
        <g className="map-names">
          <MapNames layout={layout} />
        </g>
      </svg>
    </div>
  );
}

const DirectoryTopic = memo(function DirectoryTopic({
  id,
  entry,
  status,
  lit,
  onInspect,
  onHover,
}: {
  id: string;
  entry: Entry;
  status: ReturnType<typeof discovery>;
  lit: boolean;
  onInspect: (id: string) => void;
  onHover: (id: string) => void;
}) {
  return (
    <Button
      variant="index"
      onClick={() => onInspect(id)}
      onFocus={() => onHover(id)}
      onBlur={() => onHover("")}
      onMouseEnter={() => onHover(id)}
      data-lit={lit}
    >
      <TopicGlyph id={id} kind={entry.kind} size={42} />
      <span>
        {entry.title}
        <small>
          {degree(id)} {degree(id) === 1 ? "connection" : "connections"}
          {status && (
            <>
              {" "}
              · <VisitLabel status={status} />
            </>
          )}
        </small>
      </span>
      <ArrowRight data-icon="inline-end" />
    </Button>
  );
});

const DirectoryLink = memo(function DirectoryLink({
  index,
  from,
  fromTitle,
  label,
  toTitle,
  onShowEdge,
  onHover,
}: {
  index: number;
  from: string;
  fromTitle: string;
  label: string;
  toTitle: string;
  onShowEdge: (index: number) => void;
  onHover: (id: string) => void;
}) {
  return (
    <Button
      variant="index"
      onClick={() => onShowEdge(index)}
      onFocus={() => onHover(from)}
      onBlur={() => onHover("")}
      onMouseEnter={() => onHover(from)}
    >
      <span>
        {fromTitle} <em>{label}</em> {toTitle}
      </span>
      <ArrowRight data-icon="inline-end" />
    </Button>
  );
});

export function Directory({
  progress,
  catalog,
  inspect,
  highlight,
  hover,
  showEdge,
  resume,
  children,
}: MapProps & {
  progress: Progress | null;
  showEdge: (index: number) => void;
  resume: () => void;
  children?: ReactNode;
}) {
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState("Cells");
  const query = normalizeLabel(filter);
  const actions = useRef({ inspect, showEdge, hover });
  useLayoutEffect(() => {
    actions.current = { inspect, showEdge, hover };
  });
  const onInspect = useCallback(
    (id: string) => actions.current.inspect(id),
    [],
  );
  const onShowEdge = useCallback(
    (index: number) => actions.current.showEdge(index),
    [],
  );
  const onHover = useCallback((id: string) => actions.current.hover(id), []);
  const all = useMemo(() => Object.entries(catalog), [catalog]);
  const cells = useMemo(
    () => all.filter(([, entry]) => entry.kind === "Cell"),
    [all],
  );
  const { topics, links } = useMemo(() => {
    const matches = (e: Entry) =>
      [e.title, e.kind, ...e.aliases].some((s) =>
        normalizeLabel(s).includes(query),
      );
    return {
      topics: (tab === "Cells" ? cells : all)
        .filter(([, entry]) => matches(entry))
        .sort(([, a], [, b]) => a.title.localeCompare(b.title, "en")),
      links:
        tab === "Links"
          ? edges
              .map((edge, index) => ({ ...edge, index }))
              .filter(
                ({ from, to, label }) =>
                  matches(requiredItem(catalog, from)) ||
                  matches(requiredItem(catalog, to)) ||
                  normalizeLabel(label).includes(query),
              )
          : [],
    };
  }, [all, catalog, cells, query, tab]);
  const count = tab === "Links" ? links.length : topics.length;
  return (
    <Card
      as="aside"
      aria-label="Network directory"
      className="directory atlas-panel"
    >
      <div className="journey-head">
        <span className="eyebrow">Explore the atlas</span>
        <h1 id="reading" tabIndex={-1}>
          Immune network
        </h1>
        {children}
        {progress && (
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <VisitLabel status="Unvisited" />
            <VisitLabel status="Visited" />
            <span className="text-xs text-muted-foreground">
              {
                all.filter(([id]) => discovery(id, progress) === "Visited")
                  .length
              }{" "}
              of {all.length} topics
            </span>
          </div>
        )}
        <div className="mb-3 flex gap-2">
          {(
            [
              ["Cells", cells.length],
              ["Topics", all.length],
              ["Links", edges.length],
            ] as const
          ).map(([name, n]) => (
            <Button
              variant="tab"
              className="min-h-9 flex-1 gap-1 bg-muted p-1 text-caption text-secondary-foreground"
              key={name}
              aria-pressed={tab === name}
              onClick={() => {
                setTab(name);
                setFilter("");
                hover("");
              }}
            >
              {name} <small className="text-xs">{n}</small>
            </Button>
          ))}
        </div>
        <label
          htmlFor="network-filter"
          className="flex items-center rounded-lg border border-input bg-field pl-3 text-muted-foreground"
        >
          <Search />
          <Input
            className="my-0 border-0 bg-transparent p-2.5 text-foreground"
            id="network-filter"
            aria-label="Filter network"
            aria-controls="network-results"
            type="search"
            placeholder={"Find " + tab.toLowerCase()}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
        <SearchStatus
          heading="h2"
          id="network-results"
          count={count}
          empty={`No matches in ${tab.toLowerCase()}.`}
        />
        {count > 0 && (
          <SkipLink target="resume">Skip to Resume journey</SkipLink>
        )}
      </div>
      <div className="body" key={tab + query}>
        <div className="index-items" onMouseLeave={() => onHover("")}>
          {tab === "Links"
            ? links.map(({ from, to, label, index }) => (
                <DirectoryLink
                  key={index}
                  index={index}
                  from={from}
                  fromTitle={requiredItem(catalog, from).title}
                  label={label}
                  toTitle={requiredItem(catalog, to).title}
                  onShowEdge={onShowEdge}
                  onHover={onHover}
                />
              ))
            : topics.map(([id, e]) => (
                <DirectoryTopic
                  key={id}
                  id={id}
                  entry={e}
                  status={discovery(id, progress)}
                  lit={id === highlight}
                  onInspect={onInspect}
                  onHover={onHover}
                />
              ))}
        </div>
      </div>
      <div className="footer flex items-center gap-2.5">
        <Button id="resume" variant="action" onClick={resume}>
          <CornerUpLeft />
          Resume journey
        </Button>
      </div>
    </Card>
  );
}
