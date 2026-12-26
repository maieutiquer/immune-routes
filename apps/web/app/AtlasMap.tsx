import { type Entry, normalizeLabel } from "@repo/knowledge-base/model";
import { edges } from "@repo/knowledge-base/network";
import { ArrowRight, CornerUpLeft, Search } from "lucide-react";
import { memo, type ReactNode, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import { requiredItem } from "./catalog";
import { SearchStatus, SkipLink } from "./Controls";
import type { Layout } from "./graph-layout.server";
import { NetworkGlyph, TopicGlyph } from "./TopicGlyph";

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
export function topicAt(map: Element, x: number, y: number, touch: boolean) {
  const named = Array.from(map.querySelectorAll("[data-name] tspan")).find(
    (line) => {
      const box = line.getBoundingClientRect();
      return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    },
  );
  const name = named?.closest<SVGElement>("[data-name]")?.dataset.name;
  if (touch && name) return name;
  let best: string | undefined;
  let shortest = touch ? 22 : 6;
  for (const node of map.querySelectorAll<SVGGElement>(".map-node")) {
    const box = node.querySelector(".map-halo")!.getBoundingClientRect();
    const distance =
      Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y) -
      box.width / 2;
    if (distance <= shortest) {
      shortest = distance;
      best = node.dataset.inspect;
    }
  }
  // Half of the ring lies outside its radius and still belongs to the drawing.
  return shortest > 2 && name ? name : best;
}

type Place = Layout[string];

const MapNode = memo(function MapNode({
  id,
  kind,
  place: { x, y, r },
  active,
  dimmed,
  hover,
}: {
  id: string;
  kind: string;
  place: Place;
  active: boolean;
  dimmed: boolean;
  hover: (id: string) => void;
}) {
  return (
    <g
      transform={`translate(${x} ${y})`}
      data-inspect={id}
      data-active={active || undefined}
      data-dimmed={dimmed || undefined}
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
  catalog,
  layout,
  highlight,
  hover,
}: Omit<MapProps, "inspect"> & { layout: Layout }) {
  const adjacent = new Set<string>();
  if (highlight)
    for (const { from, to } of edges)
      if (from === highlight || to === highlight) adjacent.add(from).add(to);
  const lit = Object.hasOwn(layout, highlight);
  return (
    <svg
      className="atlas-map"
      role="img"
      aria-label="All immune connections"
      viewBox="0 0 840 560"
      width="100%"
      height="100%"
      data-tracing={lit || undefined}
    >
      <desc>
        Each line connects two related topics. Choose a topic to see named
        relationships and sources. Positions are schematic. Use the directory
        for keyboard access to every topic.
      </desc>
      <MapLinks layout={layout} />
      {/* A quiet shimmer behind the named hubs. It says nothing about them. */}
      <g className="map-twinkles" aria-hidden="true">
        {Object.entries(layout).map(
          ([id, { x, y, r, name }]) =>
            name?.level === 1 && (
              <circle key={id} cx={x} cy={y} r={r + 11} fill="#58e3cf" />
            ),
        )}
      </g>
      {lit && <LitLinks key={highlight} layout={layout} id={highlight} />}
      {Object.entries(catalog).map(([id, { kind }]) => (
        <MapNode
          key={id}
          id={id}
          kind={kind}
          place={requiredItem(layout, id)}
          active={highlight === id}
          dimmed={lit && !adjacent.has(id) && highlight !== id}
          hover={hover}
        />
      ))}
      <g className="map-names" aria-hidden="true">
        <MapNames layout={layout} />
      </g>
    </svg>
  );
}

export function Directory({
  catalog,
  inspect,
  highlight,
  hover,
  showEdge,
  resume,
  children,
}: MapProps & {
  showEdge: (index: number) => void;
  resume: () => void;
  children?: ReactNode;
}) {
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState("Cells");
  const query = normalizeLabel(filter);
  const matches = (e: Entry) =>
    [e.title, e.kind, ...e.aliases].some((s) =>
      normalizeLabel(s).includes(query),
    );
  const all = Object.entries(catalog);
  const cells = all.filter(([, entry]) => entry.kind === "Cell");
  const topics = (tab === "Cells" ? cells : all)
    .filter(([, entry]) => matches(entry))
    .sort(([, a], [, b]) => a.title.localeCompare(b.title, "en"));
  const links = edges
    .map((edge, index) => ({ ...edge, index }))
    .filter(
      ({ from, to, label }) =>
        matches(requiredItem(catalog, from)) ||
        matches(requiredItem(catalog, to)) ||
        normalizeLabel(label).includes(query),
    );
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
        <div className="index-items" onMouseLeave={() => hover("")}>
          {tab === "Links"
            ? links.map(({ from, to, label, index }) => (
                <Button
                  variant="index"
                  key={index}
                  onClick={() => showEdge(index)}
                  onFocus={() => hover(from)}
                  onBlur={() => hover("")}
                  onMouseEnter={() => hover(from)}
                >
                  <span>
                    {requiredItem(catalog, from).title} <em>{label}</em>{" "}
                    {requiredItem(catalog, to).title}
                  </span>
                  <ArrowRight data-icon="inline-end" />
                </Button>
              ))
            : topics.map(([id, e]) => (
                <Button
                  variant="index"
                  key={id}
                  onClick={() => inspect(id)}
                  onFocus={() => hover(id)}
                  onBlur={() => hover("")}
                  onMouseEnter={() => hover(id)}
                  data-lit={id === highlight}
                >
                  <TopicGlyph id={id} kind={e.kind} size={42} />
                  <span>
                    {e.title}
                    <small>
                      {degree(id)}{" "}
                      {degree(id) === 1 ? "connection" : "connections"}
                    </small>
                  </span>
                  <ArrowRight data-icon="inline-end" />
                </Button>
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
