import type { Entry } from "@repo/knowledge-base";
import { normalizeLabel } from "@repo/knowledge-base/model";
import { edges } from "@repo/knowledge-base/network";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  CornerUpLeft,
  Filter,
  List,
} from "lucide-react";
import { type ReactNode, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { requiredItem } from "./catalog";
import { Dialog, SearchStatus } from "./Controls";
import { discovery } from "./learning";
import { labelledLimit, type Neighbours } from "./neighbourhood";
import type { Progress } from "./progress";
import { TopicGlyph } from "./TopicGlyph";

export function Connections({
  children,
  progress,
  links,
  catalog,
  focus,
  inspect,
  highlight,
  toggle,
}: {
  children: (visible: Neighbours, selection: string) => ReactNode;
  links: Neighbours;
  progress: Progress | null;
  catalog: Record<string, Entry>;
  focus: string;
  inspect: (id: string) => void;
  highlight: boolean;
  toggle: () => void;
}) {
  const title = requiredItem(catalog, focus).title;
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const query = normalizeLabel(filter);
  const shown = links.filter(({ id, index }) => {
    const entry = requiredItem(catalog, id);
    return [entry.title, ...entry.aliases, edges[index]!.label].some((text) =>
      normalizeLabel(text).includes(query),
    );
  });

  const [requested, select] = useState("");
  const dense = links.length > labelledLimit;
  const incoming = links.filter(({ index }) => edges[index]!.to === focus);
  const outgoing = links.filter(({ index }) => edges[index]!.from === focus);
  const lesson = links.filter((link) => link.lesson);
  const groups = new Map<string, Neighbours>([
    ["Incoming", incoming],
    ["Outgoing", outgoing],
    ["Lesson", lesson],
  ]);
  const kinds = new Set(links.map(({ id }) => requiredItem(catalog, id).kind));
  for (const kind of [...kinds].sort()) {
    groups.set(
      kind,
      links.filter(({ id }) => requiredItem(catalog, id).kind === kind),
    );
  }
  // The same centre can survive a change of lesson.
  for (const [name, group] of groups) {
    if (!group.length || group.length === links.length) groups.delete(name);
  }
  const selection = groups.has(requested) ? requested : "";
  const visible = groups.get(selection) ?? links;
  const incomingLink = visible.find((link) => link.previous);
  const previous = incomingLink && edges[incomingLink.index];
  const hasLesson = visible.some((link) => link.lesson && !link.previous);
  return (
    <>
      {children(visible, selection)}
      <div className="network-actions flex flex-wrap items-center justify-center gap-x-3 text-caption mobile:gap-x-2">
        {previous && (
          <div
            key={incomingLink.index}
            className="hidden basis-full text-center text-sm text-secondary-foreground mobile:block"
          >
            {/* The same mark as on the topic itself. */}
            <CornerUpLeft className="mr-1.5 inline size-4 text-[#ffce87]" />
            {requiredItem(catalog, previous.from).title}{" "}
            <strong className="text-primary">{previous.label}</strong>{" "}
            {requiredItem(catalog, previous.to).title}
          </div>
        )}
        {dense && (
          <label className="relative flex items-center text-secondary-foreground">
            <Filter
              aria-hidden="true"
              className="pointer-events-none absolute left-2 size-4"
            />
            <select
              className="h-11 max-w-48 cursor-pointer appearance-none rounded-xl border border-input bg-card px-8 font-sans text-caption font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring mobile:max-w-41 mobile:px-7"
              aria-label="Filter map connections"
              value={selection}
              onChange={(event) => select(event.target.value)}
            >
              <option value="">All ({links.length})</option>
              {[...groups].map(([name, group]) => (
                <option key={name} value={name}>
                  {`${name} (${group.length})`}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-2 size-4"
            />
          </label>
        )}
        <Button
          variant="link"
          aria-haspopup="dialog"
          className="min-h-11"
          onClick={() => {
            setFilter("");
            setOpen(true);
          }}
        >
          <List data-icon="inline-start" />
          {dense ? (
            <span>
              List all {links.length}
              <span className="mobile:sr-only"> connections</span>
            </span>
          ) : (
            links.length + (links.length === 1 ? " connection" : " connections")
          )}
        </Button>
        {links.some((link) => link.lesson && !link.previous) && (
          <Button
            variant="tab"
            className="min-h-11 px-2 text-caption"
            disabled={!hasLesson}
            aria-pressed={hasLesson && highlight}
            onClick={toggle}
          >
            <BookOpen className="hidden size-4 mobile:block" />
            <span className={dense ? "mobile:sr-only" : undefined}>
              Lesson links
            </span>
          </Button>
        )}
        {open && (
          <Dialog title={title + " connections"} close={() => setOpen(false)}>
            <p>
              Choose a connection to explore the other topic. Select an arrow on
              the map for evidence.
            </p>
            <Input
              type="search"
              aria-label="Filter connections"
              aria-controls="direct-results"
              placeholder="Filter connections"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <div className="index-items">
              <SearchStatus
                id="direct-results"
                count={shown.length}
                empty="No matching connections."
              />
              {shown.map(({ index, id }) => {
                const edge = edges[index]!;
                const neighbour = requiredItem(catalog, id);
                const topic = (
                  <span className="inline-flex max-w-full items-center gap-1 align-middle">
                    <span data-icon="inline-start" className="flex shrink-0">
                      <TopicGlyph id={id} kind={neighbour.kind} size={22} />
                    </span>
                    <span>{neighbour.title}</span>
                  </span>
                );
                return (
                  <Button
                    variant="index"
                    key={index}
                    onClick={() => {
                      setOpen(false);
                      inspect(id);
                    }}
                  >
                    <span>
                      {edge.from === id ? topic : title} <em>{edge.label}</em>{" "}
                      {edge.to === id ? topic : title}
                      {progress && (
                        <small>
                          {`${neighbour.title} · ${discovery(id, progress)}`}
                        </small>
                      )}
                    </span>
                    <ChevronRight data-icon="inline-end" />
                  </Button>
                );
              })}
            </div>
          </Dialog>
        )}
      </div>
    </>
  );
}
