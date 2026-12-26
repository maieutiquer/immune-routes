import { data } from "react-router";

import { BookIcon, useCommentary } from "../AtlasBook";
import { features } from "../features.server";
import { NetworkGlyph } from "../TopicGlyph";
import type { Route } from "./+types/missing";

export function meta() {
  return [{ title: "View not found | Immune Routes" }];
}

export function loader() {
  return data(
    { features, accountsEnabled: Boolean(process.env.DATABASE_URL) },
    404,
  );
}

// Unmatched submissions are missing URLs too, not application errors.
export function action() {
  throw new Response(null, { status: 404 });
}

export default function Missing({ loaderData }: Route.ComponentProps) {
  const commentary = useCommentary(
    loaderData.features.commentary,
    loaderData.accountsEnabled,
  );

  return (
    <main className="error-view lost">
      <h1>View not found</h1>
      <p>Check the link or start from the first view.</p>
      <p className="lost-links">
        <a href="/">Open Immune Routes</a>
        <a href="/guide">Find a journey in the study guide</a>
        <a href="/practice">Play a round of Who’s that cell?</a>
      </p>
      <div className="lost-scene">
        {/* Off the edge of the map, looking for the way back. */}
        <span className="lost-cell" aria-hidden="true">
          <svg viewBox="-60 -60 120 120">
            <NetworkGlyph id="macrophage" kind="Cell" />
          </svg>
        </span>
        {commentary && (
          <span className="lost-book" aria-hidden="true">
            <BookIcon size={96} />
          </span>
        )}
      </div>
      {commentary && (
        <details>
          <summary>Ask Atlas what happened</summary>
          <p>“Ah. I was holding myself upside down.”</p>
        </details>
      )}
    </main>
  );
}
