import type { Entry } from "@repo/knowledge-base";
import { mechanisms } from "@repo/knowledge-base/mechanisms";
import { sites } from "@repo/knowledge-base/sites";
import { ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { Study } from "./journey";
import { discovery } from "./learning";
import type { Progress } from "./progress";

export type ProgressSection = "library" | "journeys" | "anatomy" | "mechanism";

export function ProgressSummary({
  data,
  saved,
  catalog,
  studies,
  browse,
}: {
  data: Progress;
  saved: boolean;
  catalog: Record<string, Entry>;
  studies: Study[];
  browse: (section: ProgressSection) => void;
}) {
  const journeys = ["linked", ...studies.map(({ id }) => id)];
  const finished = journeys.filter((id) => data.journeys[id]?.finished).length;
  const rows = [
    ["Topics", "library", Object.keys(catalog)],
    ["Journeys", "journeys", journeys.map((id) => "journey-" + id)],
    ["Anatomy", "anatomy", sites.map(({ id }) => "site-" + id)],
    ["Mechanisms", "mechanism", mechanisms.map(({ id }) => "mechanism-" + id)],
    ["Quizzes", "journeys", journeys.map((id) => "quiz-" + id)],
  ] as const;
  return (
    <section className="mt-4">
      <h3>{saved ? "Explored so far" : "Explored this visit"}</h3>
      <p>Visits count when you open the current version.</p>
      {rows.map(([label, section, ids]) => {
        const statuses = ids.map((id) => discovery(id, data));
        const count = statuses.filter((status) => status === "Visited").length;
        const updated = statuses.filter(
          (status) => status === "Updated",
        ).length;
        return (
          <Button
            key={label}
            variant="index"
            className="flex w-full"
            onClick={() => browse(section)}
          >
            <span>
              {label}
              {label === "Journeys" && (
                <small className="block text-muted-foreground">
                  {`${finished} finished`}
                </small>
              )}
            </span>
            <span className="ml-auto text-right tabular-nums">
              <span>{`${count} of ${ids.length}`}</span>
              {!!updated && (
                <small className="block text-primary">{`${updated} updated`}</small>
              )}
            </span>
            <ChevronRight className="ml-0!" data-icon="inline-end" />
          </Button>
        );
      })}
    </section>
  );
}
