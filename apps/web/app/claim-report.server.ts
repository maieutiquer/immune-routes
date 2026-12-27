import type { Claim } from "@repo/knowledge-base";

import { allClaims } from "./claims.ts";
import { publicOrigin } from "./discovery.ts";

const catalog: Record<string, Claim> = allClaims;

// Build the report from the catalog alone. The ID comes from a query string,
// so an unknown value must return nothing and never reach the page.
export function claimReport(
  id: string | null,
  {
    email,
    release,
  }: { email?: string | undefined; release?: string | undefined },
) {
  if (id === null || !Object.hasOwn(catalog, id)) return;
  const claim = catalog[id]!;
  const text = [
    "Claim: " + id,
    "Link: " + publicOrigin + "/evidence?claim=" + id,
    "Current wording: " + claim.text,
    "Scope: " + claim.limit,
    "Cited source: " + claim.source,
    "Passage: " + claim.locator,
    "Source link: " + claim.url,
    ...(release ? ["Release: " + release] : []),
    "",
    "What is wrong:",
    "",
    "Better source, with the page or figure:",
    "",
  ].join("\n");
  return {
    id,
    text,
    mailto:
      email &&
      "mailto:" +
        email +
        "?subject=" +
        encodeURIComponent("Problem with claim " + id) +
        "&body=" +
        encodeURIComponent(text.replaceAll("\n", "\r\n")),
  };
}
