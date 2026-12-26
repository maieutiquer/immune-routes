import { entries, studies } from "@repo/knowledge-base";
import { predictions } from "@repo/knowledge-base/predictions";
import { ArrowRight, ArrowUpRight, RotateCcw, Sparkles } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";

import { AtlasLine, useCommentary } from "../AtlasBook";
import { requiredItem } from "../catalog";
import { pageMeta } from "../discovery";
import { features } from "../features.server";
import { practiceLine } from "../margins";
import { PublicPage } from "../Notices";
import {
  advance,
  collection,
  deal,
  type Deck,
  deckCards,
  decks,
  guests,
  miss,
  nameCard,
  neighbours,
  optionsFor,
  readDeck,
  shuffle,
} from "../practice";
import { Predict } from "../Predict";
import { Portrait, RecallCard, topicLink } from "../Recall";
import type { Route } from "./+types/practice";

export function meta() {
  return pageMeta(
    "/practice",
    "Who’s that cell? · Immune Routes",
    "Name immune cells, molecules and organs from a silhouette and a clue. Each round brings back the ones you missed.",
    {
      "@type": ["WebPage", "LearningResource"],
      learningResourceType: "Flashcards",
      educationalUse: "Self-study",
    },
  );
}

export function loader() {
  return {
    // Shuffle on the server so that the first card is in the page as sent.
    seed: crypto.randomUUID(),
    accountsEnabled: Boolean(process.env.DATABASE_URL),
    commentaryAvailable: features.commentary,
    journeys: studies.map(({ id, section, topics }) => ({
      id,
      section,
      topics,
    })),
    predictions,
    catalog: entries,
  };
}

type Data = Pick<
  Route.ComponentProps["loaderData"],
  "catalog" | "journeys" | "predictions"
> & { commentary: boolean };

const covers: Record<Deck["id"], string> = {
  all: "macrophage",
  foundations: "thymus",
  innate: "neutrophil",
  adaptive: "antibody",
  together: "microfold",
  regulation: "treg",
};

const lines = [
  "My index would be excellent at this game. We don’t let it play.",
  "I once spent an hour as a silhouette. Someone had closed me.",
  "Six portraits and nobody blinked. Professionals.",
  "I tried to look mysterious in the dark. I have a very recognisable spine.",
  "Lovely turnout. I’ll put them all on facing pages.",
  "I’d frame these, but I’m already bound to something.",
];

function Title({ children }: { children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <h1 ref={heading} tabIndex={-1} className="recall-title">
      {children}
    </h1>
  );
}

function Game({
  data,
  chosen,
  seed,
  number,
  again,
}: {
  data: Data;
  chosen: Deck;
  seed: string;
  number: number;
  again: () => void;
}) {
  const { catalog, journeys, predictions, commentary } = data;
  const next = useRef<HTMLButtonElement>(null);
  const [round, setRound] = useState(() =>
    deal(deckCards(chosen.section, journeys), seed, number),
  );
  const [named, setNamed] = useState(false);
  const topics = new Set(
    journeys
      .filter(({ section }) => !chosen.section || section === chosen.section)
      .flatMap((journey) => journey.topics),
  );
  const guesses = shuffle(
    predictions.filter(({ topic }) => topics.has(topic)),
    seed,
  );
  const guess = guesses[number % guesses.length];
  const turn = round.turns[round.at];
  useEffect(() => {
    if (named) next.current?.focus({ preventScroll: true });
  }, [named]);
  // Each screen starts at the top on a phone.
  useEffect(() => {
    if (round.at) window.scrollTo({ top: 0 });
  }, [round.at]);

  function proceed() {
    setNamed(false);
    setRound(advance);
  }

  if (turn)
    return (
      <div className="recall">
        <div className="recall-status">
          <p>
            <span className="sr-only">
              {chosen.title}. Card {round.at + 1} of {round.turns.length}
            </span>
            <span className="recall-progress" aria-hidden="true">
              {round.turns.map((_, i) => (
                <i
                  // Turns are only added at the end.
                  key={i}
                  data-state={
                    i < round.at || (i === round.at && named)
                      ? "lit"
                      : i === round.at
                        ? "now"
                        : undefined
                  }
                />
              ))}
            </span>
          </p>
          {turn.returning ? (
            <span className="recall-note">Back for another look</span>
          ) : (
            round.streak > 1 && (
              <span className="recall-streak" key={round.streak}>
                <Sparkles aria-hidden="true" /> {round.streak} in a row
              </span>
            )
          )}
        </div>
        <RecallCard
          key={round.at}
          id={turn.id}
          catalog={catalog}
          options={optionsFor(
            turn.id,
            catalog,
            neighbours(turn.id, journeys),
            seed + number + turn.returning,
          )}
          focus
          onMiss={() => setRound(miss)}
          onNamed={(firstTry) => {
            setRound((current) => nameCard(current, firstTry));
            setNamed(true);
          }}
        >
          {() => (
            <div className="recall-bar">
              <Button ref={next} disabled={!named} onClick={proceed}>
                {named ? "Next" : "Name it to light it up"}
                {named && <ArrowRight />}
              </Button>
            </div>
          )}
        </RecallCard>
      </div>
    );

  if (guess && round.at === round.turns.length)
    return (
      <div className="recall">
        <Title>One for the road</Title>
        <p>No score on this one. What do you think happens?</p>
        <Predict {...guess} />
        <a className="recall-link" href={topicLink(guess.topic)}>
          See it in the atlas <ArrowUpRight />
        </a>
        <div className="recall-bar">
          <Button onClick={proceed}>
            See your collection <ArrowRight />
          </Button>
        </div>
      </div>
    );

  return (
    <div className="recall">
      <Title>Your collection</Title>
      <p>
        {round.missed.length
          ? "All lit up. The first ones are worth another look."
          : "All lit up. Pick one to see where it fits."}
      </p>
      <ul className="recall-collection">
        {collection(round).map((id) => {
          const { title, kind } = requiredItem(catalog, id);
          return (
            <li key={id}>
              <a href={topicLink(id)}>
                <Portrait id={id} kind={kind} />
                <strong>{title}</strong>
                {round.missed.includes(id) && <small>Another look</small>}
              </a>
            </li>
          );
        })}
      </ul>
      {commentary && (
        <AtlasLine>{shuffle(lines, seed)[number % lines.length]!}</AtlasLine>
      )}
      <p className="recall-small">
        Nothing from this round is stored or sent.{" "}
        <Link to="/practice">Choose another deck</Link>
      </p>
      <div className="recall-bar">
        <Button onClick={again}>
          <RotateCcw /> Play again with new cards
        </Button>
      </div>
    </div>
  );
}

function Decks({ catalog, journeys, commentary }: Omit<Data, "predictions">) {
  return (
    <div className="recall">
      <h1 className="recall-title">Who’s that cell?</h1>
      <p>
        Six silhouettes, one clue each. Name them to light them up. If one gets
        past you, it comes back before the end.
      </p>
      <h2 className="sr-only">Choose a deck</h2>
      <ul className="recall-decks">
        {decks.map(({ id, title, section }) => {
          const borrowed = section !== null && section in guests;
          return (
            <li key={id}>
              <Link to={"?deck=" + id}>
                <Portrait
                  id={covers[id]}
                  kind={requiredItem(catalog, covers[id]).kind}
                  lit={false}
                />
                <span>
                  <strong>{title}</strong>
                  <small>
                    {deckCards(section, journeys).length} cards
                    {borrowed && ", with guests"}
                  </small>
                </span>
                <ArrowRight />
              </Link>
            </li>
          );
        })}
      </ul>
      {commentary && <AtlasLine>{practiceLine}</AtlasLine>}
      <p className="recall-small">
        No account needed. Nothing from a round is stored or sent.
      </p>
    </div>
  );
}

export default function Practice({ loaderData }: Route.ComponentProps) {
  const [params] = useSearchParams();
  const [number, setNumber] = useState(0);
  const {
    seed,
    accountsEnabled,
    commentaryAvailable,
    journeys,
    predictions,
    catalog,
  } = loaderData;
  const commentary = useCommentary(commentaryAvailable, accountsEnabled);
  const chosen = readDeck(params);
  return (
    <PublicPage>
      {chosen ? (
        <Game
          key={chosen.id + seed + number}
          data={{ catalog, journeys, predictions, commentary }}
          chosen={chosen}
          seed={seed}
          number={number}
          again={() => setNumber(number + 1)}
        />
      ) : (
        <Decks catalog={catalog} journeys={journeys} commentary={commentary} />
      )}
    </PublicPage>
  );
}
