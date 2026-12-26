import { entries, studies } from "@repo/knowledge-base";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

import { AtlasLine, useCommentary } from "../AtlasBook";
import { requiredItem } from "../catalog";
import { journeyPath, pageMeta, publicOrigin } from "../discovery";
import { features } from "../features.server";
import { checkpoint } from "../learning";
import { ContinueReading, ReadingStatus } from "../LearningStatus";
import { guideLine } from "../margins";
import { PublicPage } from "../Notices";
import { useGuideProgress } from "../ProgressControls";
import { Portrait } from "../Recall";
import { NetworkGlyph } from "../TopicGlyph";
import type { Route } from "./+types/guide";

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [];
  return pageMeta(
    "/guide",
    "Immunology study guide · Immune Routes",
    "Choose a question about the immune system, explore an illustrated journey and check the sources behind each explanation.",
    {
      "@type": "CollectionPage",
      mainEntity: {
        "@type": "ItemList",
        itemListElement: [
          { name: "Linked recognition", url: publicOrigin + "/" },
          ...loaderData.routes.map((study) => ({
            name: study.title,
            url: publicOrigin + journeyPath(study.id),
          })),
        ].map((item, i) => ({ "@type": "ListItem", position: i + 1, ...item })),
      },
    },
  );
}

// A drawing from the journey. The first topic is the fallback, and some
// journeys have a character that says more about the question.
const covers: Record<string, string> = {
  development: "marrow",
  organs: "node",
  inflammation: "macrophage",
  recruitment: "neutrophil",
  complement: "mac",
  antiviral: "nk",
  "dendritic-specialists": "langerhans",
  "innate-signals": "ilc2",
  "b-cell-fates": "plasma",
  "thymic-selection": "thymus",
  unconventional: "gamma-delta",
  "gut-traffic": "microfold",
  "antibody-partners": "fc-receptor",
  "complement-control": "cd59",
  tolerance: "treg",
  resolution: "efferocytosis",
  hypersensitivity: "mast-cell",
  "tumour-immunity": "cd8",
};
const start = "defences";

export function loader() {
  return {
    accountsEnabled: Boolean(process.env.DATABASE_URL),
    commentaryAvailable: features.commentary,
    routes: studies.map(({ id, section, title, question, topics }) => {
      const cover = covers[id] ?? topics[0]!;
      return {
        topics,
        id,
        section,
        title,
        question,
        cover: { id: cover, kind: requiredItem(entries, cover).kind },
      };
    }),
  };
}

type Listed = Route.ComponentProps["loaderData"]["routes"][number];
type Item = { number: number; study?: Listed };

// The recommended order. The illustrated lesson needs the helper T cells
// before it and leads into the B-cell response after it.
function path(routes: Listed[]) {
  const sections = new Map<string, Item[]>();
  let number = 0;
  for (const study of routes) {
    const items = sections.get(study.section) ?? [];
    sections.set(study.section, items);
    items.push({ number: ++number, study });
    if (study.id === "helpers") items.push({ number: ++number });
  }
  return [...sections];
}

function Drawing({ id, kind }: { id: string; kind: string }) {
  return (
    <svg
      className="course-drawing"
      viewBox="-60 -60 120 120"
      aria-hidden="true"
    >
      <g className="page-drift">
        <NetworkGlyph id={id} kind={kind} />
      </g>
    </svg>
  );
}

function Stop({
  number,
  href,
  title,
  question,
  drawing,
  first = false,
  children,
}: {
  number: number;
  href: string;
  title: string;
  question: string;
  drawing: ReactNode;
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="course-stop" data-start={first}>
      <a href={href}>
        <Card className="course-card">
          <span className="course-text">
            {/* The title comes first so that each link is named after it. */}
            <strong>{title} →</strong>
            <span>{question}</span>
            {children}
          </span>
          <span className="course-art">
            {drawing}
            <span className="course-number">
              <span className="sr-only">Journey </span>
              {number}
            </span>
          </span>
          {first && <span className="course-badge">Start here</span>}
        </Card>
      </a>
    </li>
  );
}

export default function Guide({ loaderData }: Route.ComponentProps) {
  const { routes, accountsEnabled, commentaryAvailable } = loaderData;
  const { data, settings } = useGuideProgress(accountsEnabled);
  const commentary = useCommentary(commentaryAvailable, accountsEnabled);
  return (
    <PublicPage>
      <article className="relative mx-auto max-w-4xl px-4 py-8 leading-relaxed wrap-anywhere text-secondary-foreground sm:px-6">
        <h1 className="text-3xl text-foreground">Immunology study guide</h1>
        <p className="max-w-2xl text-base">
          New to immunology? Start with <strong>Two arms of immunity</strong>{" "}
          and follow the numbers. Already know your way around? Pick any
          question. Each journey ends with a quiz.
        </p>
        <ContinueReading data={data} studies={routes} />
        {commentary && <AtlasLine>{guideLine}</AtlasLine>}
        {path(routes).map(([section, items], part) => (
          <section key={section} className="mt-9">
            <h2 className="mb-4 text-foreground">{section}</h2>
            <ol className="course">
              {items.map(({ number, study }) => {
                const saved = checkpoint(data, study);
                if (!study)
                  return (
                    <Stop
                      key="linked"
                      number={number}
                      href={
                        saved && !saved.finished && saved.step > 1
                          ? "/?step=" + saved.step
                          : "/"
                      }
                      title="Linked recognition"
                      question="How do a B cell and a helper T cell respond to the same protein?"
                      drawing={<Drawing id="bcell" kind="Cell" />}
                    >
                      <ReadingStatus data={data} />
                    </Stop>
                  );
                return (
                  <Stop
                    key={study.id}
                    number={number}
                    href={
                      journeyPath(study.id) +
                      "&view=mechanism" +
                      (saved && !saved.finished && saved.step > 1
                        ? "&step=" + saved.step
                        : "")
                    }
                    title={study.title}
                    question={study.question}
                    first={study.id === start}
                    drawing={
                      study.id === start ? (
                        <>
                          <Drawing id="neutrophil" kind="Cell" />
                          <Drawing id="tcell" kind="Cell" />
                        </>
                      ) : (
                        <Drawing {...study.cover} />
                      )
                    }
                  >
                    <ReadingStatus data={data} study={study} />
                  </Stop>
                );
              })}
            </ol>
            {part === 0 && (
              <a className="course-game" href="/practice">
                <Portrait id="macrophage" kind="Cell" lit={false} />
                <span>
                  <strong>Who’s that cell?</strong>
                  Name six silhouettes from their clues.
                </span>
                <ArrowRight />
              </a>
            )}
          </section>
        ))}
        <div className="mt-9 max-w-2xl">{settings}</div>
        <section className="mt-10 max-w-2xl space-y-3 [&_a]:text-primary [&_a]:underline">
          <h2 className="text-foreground">How to read the atlas</h2>
          <p>
            Choose Network for connections, Anatomy for an example location or
            Mechanism to see how something works. Steps give a reading order.
            Some describe alternatives or parallel processes.
          </p>
          <p>
            Diagrams are schematic. Choose <strong>View evidence</strong> on a
            topic to find the source passage and the limits of the claim.
          </p>
          <p>
            This atlas is for education. Independent scientific review is
            pending. Browse the <a href="/evidence">evidence index</a> or read
            our <a href="/science">scientific standards</a>.
          </p>
          <p>
            AI agents assist with code and content preparation. Explore the{" "}
            <a href="/engineering">engineering decisions and tests</a> behind
            the atlas.
          </p>
        </section>
      </article>
    </PublicPage>
  );
}
