import interFont from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import manropeFont from "@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2?url";
import { ArtworkProvider } from "@repo/visualisations/Artwork";
import { useEffect } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useRouteLoaderData,
} from "react-router";

import { Button } from "@/components/ui/button";

import type { Route } from "./+types/root";
import { currentVisit } from "./analytics";
import { PlaybackSettings } from "./Playback";
import type { loader as atlasLoader } from "./routes/home";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";

import "./app.css";
import "./motion.css";
import "./web-network.css";
import "./sites.css";
import "./mechanisms.css";
import "./explore.css";
import "./lesson.css";

// Every page uses both faces. Request them with the stylesheet, before the
// browser has laid out any text that needs them.
export function links(): Route.LinkDescriptors {
  return [interFont, manropeFont].map((href) => ({
    rel: "preload",
    href,
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  }));
}

export function meta() {
  return [{ title: "Immune Routes — Interactive immune atlas" }];
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <meta charSet="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <link rel="icon" type="image/svg+xml" href="/mark.svg" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return (
    <ArtworkProvider>
      <PlaybackSettings>
        <Outlet />
      </PlaybackSettings>
    </ArtworkProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const response = isRouteErrorResponse(error);
  const missing = response && error.status === 404;
  // Only the atlas offers usage sharing. Other pages have no settings here.
  const analytics =
    useRouteLoaderData<typeof atlasLoader>("routes/home")?.features.analytics ??
    null;
  useEffect(() => {
    if (!response) currentVisit(analytics)?.("browser_error");
  }, [response, analytics]);
  return (
    <main className="error-view">
      <div role={missing ? undefined : "alert"}>
        <h1>{missing ? "View not found" : "Couldn’t load the atlas"}</h1>
        <p>
          {missing
            ? "Check the link or start from the first view."
            : "Try reloading the page."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {!missing && (
          <Button
            variant="outline"
            className="w-auto px-5"
            onClick={() => window.location.reload()}
          >
            Reload
          </Button>
        )}
        <a href="/">Open Immune Routes</a>
      </div>
    </main>
  );
}
