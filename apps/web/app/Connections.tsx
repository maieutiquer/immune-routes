import type { Entry } from "@repo/knowledge-base";
import { normalizeLabel } from "@repo/knowledge-base/model";
import { edges } from "@repo/knowledge-base/network";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  List,
} from "lucide-react";
import { type ReactNode, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { requiredItem } from "./catalog";
import { Dialog, SearchStatus } from "./Controls";
import { maxNeighbours, type Neighbours } from "./neighbourhood";

export function Connections({
  children,
  links,
  catalog,
  focus,
  inspect,
  highlight,
  toggle,
}: {
  children: (visible: Neighbours, page: number) => ReactNode;
  links: Neighbours;
  catalog: Record<string, Entry>;
  focus: string;
  inspect: (id: string) => void;
  highlight: boolean;
  toggle: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const query = normalizeLabel(filter);
  const shown = links.filter(({ id, index }) => {
    const entry = requiredItem(catalog, id);
    return [entry.title, ...entry.aliases, edges[index]!.label].some((text) =>
      normalizeLabel(text).includes(query),
    );
  });
  const previous = links[0]?.previous ? edges[links[0].index] : undefined;
  const [page, setPage] = useState(0);
  // Keep the way back in slot one while the remaining spokes turn over.
  const pinned = previous ? 1 : 0;
  const size = maxNeighbours - pinned;
  const pages = Math.ceil((links.length - pinned) / size);
  const start = pinned + page * size;
  const visible = links
    .slice(0, pinned)
    .concat(links.slice(start, start + size));
  const hasLesson = visible.some((link) => link.lesson && !link.previous);
  return (
    <>
      {children(visible, page)}
      <div className="network-actions flex flex-wrap items-center justify-center gap-x-3 text-caption">
        {previous && (
          <div className="hidden basis-full text-center text-sm text-secondary-foreground mobile:block">
            {/* The same mark as on the topic itself. */}
            <CornerUpLeft className="mr-1.5 inline size-4 text-[#ffce87]" />
            {requiredItem(catalog, previous.from).title}{" "}
            <strong className="text-primary">{previous.label}</strong>{" "}
            {requiredItem(catalog, previous.to).title}
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center rounded-xl border border-border bg-card">
            <Button
              variant="icon"
              aria-label="Previous connections"
              onClick={() => setPage((page + pages - 1) % pages)}
            >
              <ChevronLeft />
            </Button>
            <output
              aria-live="polite"
              aria-atomic="true"
              className="text-center font-semibold tabular-nums"
            >
              <span className="mobile:sr-only">Page </span>
              {page + 1} of {pages}
            </output>
            <Button
              variant="icon"
              aria-label="Next connections"
              onClick={() => setPage((page + 1) % pages)}
            >
              <ChevronRight />
            </Button>
          </div>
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
          {pages > 1 ? (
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
            <span className={pages > 1 ? "mobile:sr-only" : undefined}>
              Lesson links
            </span>
          </Button>
        )}
        {open && (
          <Dialog
            title={requiredItem(catalog, focus).title + " connections"}
            close={() => setOpen(false)}
          >
            <p>
              Choose a connection to explore the other topic. Select the arrow
              label on the map for evidence.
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
                      {requiredItem(catalog, edge.from).title}{" "}
                      <em>{edge.label}</em>{" "}
                      {requiredItem(catalog, edge.to).title}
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
