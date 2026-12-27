import type { Entry } from "@repo/knowledge-base";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import {
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import { Button } from "@/components/ui/button";

import { requiredItem } from "./catalog";
import { clueFor, deck, introduce, optionsFor, shuffle } from "./practice";
import { NetworkGlyph } from "./TopicGlyph";

import "./practice.css";

type Catalog = Record<string, Entry>;

const questions: Record<string, string> = {
  Cell: "Who’s that cell?",
  Molecule: "What’s that molecule?",
  Receptor: "What’s that receptor?",
  Organ: "Which organ is that?",
  Location: "Where are we?",
};

export function topicLink(id: string) {
  return "/?map=focus&topic=" + encodeURIComponent(id);
}

export function Portrait({
  id,
  kind,
  lit = true,
}: {
  id: string;
  kind: string;
  lit?: boolean;
}) {
  return (
    <span className="recall-portrait" data-lit={lit} aria-hidden="true">
      <span className="recall-drift">
        <svg className="recall-shade" viewBox="-60 -60 120 120">
          <NetworkGlyph id={id} kind={kind} />
        </svg>
        {lit && (
          <svg className="recall-colour" viewBox="-60 -60 120 120">
            <NetworkGlyph id={id} kind={kind} />
          </svg>
        )}
      </span>
    </span>
  );
}

// One card. The reader keeps trying until the drawing lights up, and each
// other choice explains itself on the way.
export function RecallCard({
  id,
  options,
  catalog,
  level: Heading = "h1",
  focus = false,
  onMiss,
  onNamed,
  children,
}: {
  id: string;
  options: readonly string[];
  catalog: Catalog;
  level?: "h1" | "h3";
  // The game moves focus to each new card. An embedded card leaves it alone.
  focus?: boolean;
  onMiss?: () => void;
  onNamed?: (firstTry: boolean) => void;
  children?: (named: boolean) => ReactNode;
}) {
  const entry = requiredItem(catalog, id);
  const heading = useRef<HTMLHeadingElement>(null);
  const [tried, setTried] = useState<string[]>([]);
  const [named, setNamed] = useState(false);
  const latest = tried.at(-1);
  useEffect(() => {
    if (focus) heading.current?.focus({ preventScroll: true });
  }, [focus]);

  function choose(option: string) {
    if (named || tried.includes(option)) return;
    if (option === id) {
      setNamed(true);
      onNamed?.(!tried.length);
    } else {
      setTried([...tried, option]);
      if (!tried.length) onMiss?.();
    }
  }

  function press(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    const option = /^[1-3]$/.test(event.key) && options[Number(event.key) - 1];
    if (!option) return;
    event.preventDefault();
    choose(option);
  }

  return (
    // Number keys work only while focus is inside the card, so they can't clash
    // with a screen reader. The buttons do the same job.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section
      className="recall-card"
      data-named={named}
      aria-label={questions[entry.kind]}
      onKeyDown={press}
      tabIndex={-1}
    >
      <Portrait id={id} kind={entry.kind} lit={named} />
      <Heading
        ref={heading}
        tabIndex={-1}
        className="recall-title"
        key={named ? "named" : "hidden"}
      >
        {named ? entry.title : questions[entry.kind]}
      </Heading>
      {named ? (
        <p className="recall-clue recall-answer" key="answer">
          {entry.description}{" "}
          <a href={topicLink(id)}>
            See it in the atlas <ArrowUpRight />
          </a>
        </p>
      ) : (
        <p className="recall-clue" key="clue">
          {clueFor(id, entry).map((text, i) => (
            // The clue never reorders.
            <Fragment key={i}>
              {i > 0 && (
                <span className="recall-gap">
                  <span className="sr-only">(hidden name)</span>
                </span>
              )}
              {text}
            </Fragment>
          ))}
        </p>
      )}
      <ul className="recall-options">
        {options.map((option, i) => {
          const missed = tried.includes(option);
          const right = named && option === id;
          const other = requiredItem(catalog, option);
          return (
            <li key={option}>
              <button
                type="button"
                className="recall-option"
                data-state={right ? "right" : missed ? "missed" : undefined}
                aria-disabled={named || missed}
                onClick={() => choose(option)}
              >
                <kbd aria-hidden="true">{i + 1}</kbd>
                <span>
                  <strong>{other.title}</strong>
                  {missed && <small>{introduce(option, other)}</small>}
                </span>
                {right && <Check aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
      <output className="sr-only" aria-live="polite">
        {named
          ? "Yes. " + entry.title + "."
          : latest
            ? "Not yet. " + introduce(latest, requiredItem(catalog, latest))
            : ""}
      </output>
      {children?.(named)}
    </section>
  );
}

// Topics such as processes have no card.
function recallTopic(topics: readonly string[], seed: string) {
  return shuffle(
    topics.filter((id) => Object.hasOwn(deck, id)),
    seed,
  )[0];
}

// One card for a lesson. It renders nothing when none of its topics has a card.
export function Recall({
  topics,
  catalog,
  seed,
  done,
}: {
  topics: string[];
  catalog: Catalog;
  seed: string;
  done?: () => void;
}) {
  const id = recallTopic(topics, seed);
  if (!id) return null;
  return (
    <div className="recall recall-embedded">
      <RecallCard
        key={seed + id}
        id={id}
        catalog={catalog}
        options={optionsFor(id, catalog, topics, seed)}
        level="h3"
      >
        {(named) =>
          named &&
          done && (
            <Button className="recall-continue" onClick={done}>
              Continue <ArrowRight />
            </Button>
          )
        }
      </RecallCard>
    </div>
  );
}
