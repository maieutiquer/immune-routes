import type { Entry } from "@repo/knowledge-base";
import {
  ArrowRight,
  ChevronRight,
  CircleCheck,
  PlayCircle,
  Route as RouteIcon,
  Trophy,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { requiredItem } from "./catalog";
import { Dialog } from "./Controls";
import { examples } from "./Examples";
import type { Study } from "./journey";
import { discovery } from "./learning";
import { ReadingStatus } from "./LearningStatus";
import { Playback } from "./Playback";
import type { Progress } from "./progress";
import { TopicGlyph } from "./TopicGlyph";
import { VisitMark } from "./VisitMark";

export function Example({
  id,
  catalog,
  inspecting = false,
  tour = false,
}: {
  id: string;
  catalog: Record<string, Entry>;
  inspecting?: boolean;
  tour?: boolean;
}) {
  const example = examples[id];
  if (!example) return null;
  const title = requiredItem(catalog, id).title;
  return (
    <Playback
      key={id}
      frames={example.captions.map((caption) => ({ title, caption }))}
      illustration={<example.Drawing />}
      inspecting={inspecting ? id : ""}
      tour={tour}
    />
  );
}

export function Review({
  study,
  catalog,
  answer,
  quiz = false,
}: {
  study: Study | undefined;
  catalog: Record<string, Entry>;
  answer?: string | undefined;
  quiz?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const title = quiz ? "Replay explanation" : "Topic tour";
  const topics = study?.topics ?? [];
  // Keep the published reading order. Quiz review starts on the graded topic.
  const start = answer ? topics.indexOf(answer) : 0;
  return (
    <>
      <Button
        variant="link"
        type="button"
        className="review min-h-10 text-sm"
        onClick={() => setOpen(true)}
      >
        <PlayCircle />
        {title}
      </Button>
      {open && (
        <Dialog
          close={() => setOpen(false)}
          title={study?.title ?? "Linked recognition"}
        >
          {answer && examples[answer] ? (
            <Example id={answer} catalog={catalog} tour />
          ) : study ? (
            <>
              <p>
                Topics in reading order. Some describe alternative processes.
              </p>
              <Playback
                tour
                initial={Math.max(0, start)}
                frames={topics.map((id) => {
                  const { title, description, kind } = requiredItem(
                    catalog,
                    id,
                  );
                  return { title, caption: description, kind };
                })}
              />
            </>
          ) : (
            <Playback tour />
          )}
        </Dialog>
      )}
    </>
  );
}

export function StudyMap({
  progress,
  study,
  catalog,
  active,
  select,
  browse,
}: {
  study: Study;
  catalog: Record<string, Entry>;
  active: string | undefined;
  progress: Progress | null;
  select: (id: string) => void;
  browse: () => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = strip.current;
    const target = rail?.querySelector<HTMLElement>("[aria-current]");
    if (rail && target)
      rail.scrollLeft =
        target.offsetLeft - (rail.clientWidth - target.offsetWidth) / 2;
  }, [active]);
  return (
    <section className="study-rail" aria-label="Journey overview">
      <div className="study-heading flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          className="route-intro"
          title={study.question}
          onClick={browse}
        >
          <RouteIcon /> <span className="mobile:hidden">{study.question}</span>
          <span className="hidden mobile:block">Steps</span>
          <ChevronRight />
        </Button>
        {active && <Review key={study.id} study={study} catalog={catalog} />}
      </div>
      <div className="study-grid" ref={strip}>
        {study.topics.map((id, i) => (
          <Button
            variant="ghost"
            className="min-h-11 flex-[1_0_130px] justify-start rounded-lg border bg-card px-2.25 py-1.25 text-left text-xs leading-tight text-secondary-foreground hover:bg-accent aria-[current=step]:border-primary aria-[current=step]:bg-selected aria-[current=step]:text-selected-foreground mobile:basis-[194px]"
            key={id}
            onClick={() => select(id)}
            aria-current={active === id ? "step" : undefined}
            aria-description={discovery(id, progress)}
          >
            <span className="kind-icon">
              <TopicGlyph
                id={id}
                kind={requiredItem(catalog, id).kind}
                size={30}
              />
            </span>
            <span className="line-clamp-2 flex-1 wrap-anywhere">
              {`${i + 1} · ${requiredItem(catalog, id).title}`}
            </span>
            <VisitMark status={discovery(id, progress)} size={18} />
          </Button>
        ))}
      </div>
    </section>
  );
}

function StudyRow({
  id,
  title,
  question,
  study,
  first = false,
  current,
  solved,
  data,
  catalog,
  start,
}: {
  // The topic drawn beside the journey.
  id: string;
  title: string;
  question: string;
  study?: Study;
  first?: boolean;
  current: boolean;
  solved: boolean;
  data: Progress | null;
  catalog: Record<string, Entry>;
  start: (study?: Study) => void;
}) {
  return (
    <Button
      variant="row"
      className="mt-2"
      aria-current={current ? "true" : undefined}
      onClick={() => start(study)}
    >
      <TopicGlyph id={id} kind={requiredItem(catalog, id).kind} size={46} />
      <span>
        <b className="font-semibold">{title}</b>
        {first && <Badge className="start-here">Start here</Badge>}
        <small className="mt-1 block text-caption text-muted-foreground">
          {question}
        </small>
        <ReadingStatus data={data} {...(study && { study })} />
      </span>
      {solved ? (
        <Trophy data-icon="inline-end" aria-label="Solved this visit" />
      ) : current ? (
        <CircleCheck data-icon="inline-end" />
      ) : (
        <ArrowRight data-icon="inline-end" />
      )}
    </Button>
  );
}

export function StudyList({
  studies,
  current,
  solved,
  data,
  catalog,
  start,
}: {
  studies: Study[];
  current: Study | undefined;
  solved: readonly string[];
  data: Progress | null;
  catalog: Record<string, Entry>;
  start: (study?: Study) => void;
}) {
  const shared = { data, catalog, start };
  return (
    <div className="journeys">
      {[...new Set(studies.map((study) => study.section))].map((section) => (
        <div className="mt-6" key={section}>
          <h3 className="text-primary">{section}</h3>
          {section === "Adaptive immunity" && (
            <StudyRow
              {...shared}
              id="bcell"
              title="Linked recognition"
              question="What do a B cell and a helper T cell each recognise?"
              current={!current}
              solved={solved.includes("linked")}
            />
          )}
          {studies
            .filter((study) => study.section === section)
            .map((study) => (
              <StudyRow
                {...shared}
                key={study.id}
                id={study.topics[0]!}
                title={study.title}
                question={study.question}
                study={study}
                first={study.id === "defences"}
                current={study.id === current?.id}
                solved={solved.includes(study.id)}
              />
            ))}
        </div>
      ))}
    </div>
  );
}
