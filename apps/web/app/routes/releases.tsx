import { ArrowRight } from "lucide-react";

import { pageMeta } from "../discovery";
import { ProjectPage } from "../ProjectPage";
import { releases } from "../releases";
import { NetworkGlyph } from "../TopicGlyph";

export function meta() {
  return pageMeta(
    "/releases",
    "What’s new · Immune Routes",
    "Try new immunology lessons and practice activities, revisit scientific clarifications and find improvements to the atlas.",
    { "@type": "CollectionPage" },
  );
}

const date = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

export default function Releases() {
  return (
    <ProjectPage title="What’s new" eyebrow="Atlas updates">
      {releases.map(({ verified, run, updates }, index) => {
        const day = verified.slice(0, 10);
        return (
          <div key={run}>
            {day !== releases[index - 1]?.verified.slice(0, 10) && (
              <h2>
                <time dateTime={day}>{date.format(new Date(verified))}</time>
              </h2>
            )}
            {updates.map(
              ({ category, title, summary, href, action, artwork }) => (
                <section
                  key={title}
                  className="grid grid-cols-[auto_1fr] items-start gap-x-5 border-b py-5 max-sm:gap-x-3"
                >
                  <svg
                    className="size-20 self-center max-sm:size-12 sm:row-span-2 sm:self-start"
                    viewBox="-58 -58 116 116"
                    aria-hidden="true"
                  >
                    <NetworkGlyph id={artwork[0]} kind={artwork[1]} small />
                  </svg>
                  <div className="self-center">
                    <div className="eyebrow">{category}</div>
                    <h3 className="mt-1! mb-0 font-title text-xl font-bold tracking-tight text-foreground normal-case">
                      {title}
                    </h3>
                  </div>
                  <div className="max-sm:col-span-2">
                    <p>{summary}</p>
                    <a
                      className="inline-flex min-h-11 items-center gap-2 font-semibold"
                      href={href}
                    >
                      {action}
                      <ArrowRight data-icon="inline-end" aria-hidden="true" />
                    </a>
                  </div>
                </section>
              ),
            )}
          </div>
        );
      })}
      <details className="mt-6 text-sm">
        <summary className="cursor-pointer py-3 font-semibold text-foreground">
          How these releases were verified
        </summary>
        <p>
          Each link opens the checks for a production release on GitHub. Times
          are in UTC.
        </p>
        <ul className="list-none p-0">
          {releases.map(({ verified, run, updates }) => (
            <li key={run} className="py-2">
              <time
                className="mr-3 inline-block text-muted-foreground"
                dateTime={verified}
              >
                {date.format(new Date(verified))} · {verified.slice(11, 16)}
              </time>
              <a rel="nofollow noreferrer" href={"/repository/" + run}>
                {updates.map(({ title }) => title).join(" · ")}
              </a>
            </li>
          ))}
        </ul>
        <p>
          The{" "}
          <a rel="nofollow noreferrer" href="/repository/deployments">
            full deployment log
          </a>{" "}
          also includes staging runs and cancelled attempts.
        </p>
      </details>
    </ProjectPage>
  );
}
