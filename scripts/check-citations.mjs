// Look for cited pages that have gone and cited papers with a retraction notice.
// Other people's websites decide the result, so never make this a required check.
import { setTimeout as sleep } from "node:timers/promises";

import { claims } from "../packages/knowledge-base/src/content.ts";
import { mechanismClaims } from "../packages/knowledge-base/src/mechanisms.ts";
import { networkClaims } from "../packages/knowledge-base/src/network.ts";
import { predictionClaims } from "../packages/knowledge-base/src/predictions.ts";
import { siteClaims } from "../packages/knowledge-base/src/sites.ts";
import { object, objects, text } from "./json.mjs";

/** @typedef {{ url: string, claims: string[] }} Source */
/** @typedef {(url: string, init: RequestInit) => Promise<Response>} Request */
/** @typedef {(ms: number) => Promise<unknown>} Pause */
/** @typedef {{ state: "ok" | "broken" | "unknown", detail: string }} Link */
/** @typedef {{ kind: "retraction" | "concern" | "correction", detail: string }} Notice */
/** @typedef {{ notices: Notice[] } | { unchecked: string }} Paper */

const headers = { "User-Agent": "citation-link-check/1.0" };
const service = "https://www.ebi.ac.uk/europepmc/webservices/rest/search";
// These pages answer 200 for any address, so an answer proves nothing.
const alwaysOk = "https://www.cancer.gov/publications/dictionaries/";
// PMC and others can answer 200 with a page that wants to see a browser.
const browserCheck =
  /<title[^>]*>[^<]*(captcha|checking your browser|just a moment|are you a robot|robot check|human verification|security check|attention required|access denied)/i;
// Every query includes this paper, which has both a retraction and an
// expression of concern. If they are missing, the answer cannot be trusted.
const control = "pmid:9500320";

/** @param {Record<string, { url: string }>} register @returns {Source[]} */
export function sources(register) {
  /** @type {Map<string, string[]>} */
  const cited = new Map();
  for (const [id, { url }] of Object.entries(register))
    cited.set(url, [...(cited.get(url) ?? []), id]);
  return [...cited].map(([url, ids]) => ({ url, claims: ids }));
}

export const catalog = sources({
  ...claims,
  ...networkClaims,
  ...siteClaims,
  ...mechanismClaims,
  ...predictionClaims,
});

/** Read an identifier only where the address states one. @param {string} address */
export function identify(address) {
  const { hostname, pathname, searchParams } = new URL(address);
  if (hostname === "pubmed.ncbi.nlm.nih.gov") {
    const pmid = /^\/(\d+)\/?$/.exec(pathname)?.[1];
    return pmid && "pmid:" + pmid;
  }
  if (hostname === "pmc.ncbi.nlm.nih.gov") {
    const pmcid = /^\/articles\/(PMC\d+)\/?$/.exec(pathname)?.[1];
    return pmcid && "pmcid:" + pmcid.toLowerCase();
  }
  if (hostname === "www.nature.com") {
    const article = /^\/articles\/([\w.-]+)\/?$/.exec(pathname)?.[1];
    return article && "doi:10.1038/" + article.toLowerCase();
  }
  const path = decodeURIComponent(pathname);
  const whole = hostname === "doi.org" ? path.slice(1) : searchParams.get("id");
  // A publisher's path can continue after the DOI, for example with /full.
  const doi =
    /^10\.\d{4,9}\/[^\s"\\]+$/.exec(whole ?? "")?.[0] ??
    /\/(10\.\d{4,9}\/[\w.()-]+)/.exec(path)?.[1];
  return doi && "doi:" + doi.toLowerCase();
}

/** Read a page up to its title. @param {Response} response */
async function opening(response) {
  const decoder = new TextDecoder();
  let html = "";
  for await (const chunk of response.body ?? []) {
    html += decoder.decode(chunk, { stream: true });
    if (/<\/title>/i.test(html) || html.length > 50_000) break;
  }
  return html;
}

/** @param {string} url @param {Request} request @param {Pause} pause @returns {Promise<Link>} */
async function checkLink(url, request, pause) {
  /** @type {Link} */
  let link = { state: "unknown", detail: "no response" };
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await pause(5000);
    try {
      const response = await request(url, {
        headers,
        signal: AbortSignal.timeout(15_000),
      });
      const { status } = response;
      const detail = "HTTP " + status;
      // PubMed answers robots with a 203 page, whether or not the paper exists.
      if (status === 200) {
        const blocked = browserCheck.test(await opening(response));
        if (blocked) return { state: "unknown", detail: "browser check" };
        return url.startsWith(alwaysOk)
          ? { state: "unknown", detail: "site answers 200 for any address" }
          : { state: "ok", detail };
      }
      await response.body?.cancel();
      link = {
        state: status === 404 || status === 410 ? "broken" : "unknown",
        detail,
      };
      // The publisher blocks robots. A second request will not change that.
      if (status === 203 || status === 403) break;
    } catch (error) {
      link = { state: "unknown", detail: failure(error) };
    }
  }
  return link;
}

/** @param {unknown} error */
function failure(error) {
  if (!(error instanceof Error)) return "no response";
  if (error.name === "TimeoutError") return "timeout";
  const { cause } = error;
  return cause instanceof Error && "code" in cause
    ? String(cause.code)
    : error.message;
}

/**
 * One request at a time per site, with a pause in between.
 * @param {Source[]} list @param {Request} request @param {Pause} pause
 */
export async function checkLinks(list, request = fetch, pause = sleep) {
  /** @type {Map<string, Source[]>} */
  const sites = new Map();
  for (const source of list) {
    const site = new URL(source.url).hostname.split(".").slice(-2).join(".");
    sites.set(site, [...(sites.get(site) ?? []), source]);
  }
  /** @type {Map<string, Link>} */
  const links = new Map();
  await Promise.all(
    [...sites.values()].map(async (site) => {
      for (const { url } of site) {
        links.set(url, await checkLink(url, request, pause));
        await pause(1000);
      }
    }),
  );
  return links;
}

/** @param {string} id */
function clause(id) {
  const kind = id.slice(0, id.indexOf(":"));
  const value = id.slice(kind.length + 1);
  if (kind === "pmid") return `(EXT_ID:${value} AND SRC:MED)`;
  return kind === "pmcid" ? `PMCID:${value.toUpperCase()}` : `DOI:"${value}"`;
}

/** @type {[Notice["kind"], RegExp][]} */
const kinds = [
  ["retraction", /^(partial )?retract.* in$/i],
  ["concern", /^expression of concern in$/i],
  ["correction", /^(erratum|correct).* in$/i],
];

/** @param {Record<string, unknown>} record @returns {Notice[]} */
function noticesOf(record) {
  const types = object(record.pubTypeList).pubType;
  if (!Array.isArray(types)) throw new Error("Missing publication types");
  const linked = record.commentCorrectionList
    ? objects(object(record.commentCorrectionList).commentCorrection)
    : [];
  /** @type {Notice[]} */
  const notices = [];
  for (const item of linked) {
    // "Retraction in" marks the paper itself. "Retraction of" marks a notice.
    const type = text(item.type);
    const kind = kinds.find(([, pattern]) => pattern.test(type))?.[0];
    const detail = type + " " + String(item.reference ?? item.id);
    if (kind) notices.push({ kind, detail });
  }
  if (
    types.includes("Retracted Publication") &&
    !notices.some(({ kind }) => kind === "retraction")
  )
    notices.push({ kind: "retraction", detail: "Retracted Publication" });
  return notices;
}

/** @param {unknown} answer @returns {Map<string, Notice[]>} */
export function readAnswer(answer) {
  /** @type {Map<string, Notice[]>} */
  const found = new Map();
  for (const record of objects(object(object(answer).resultList).result)) {
    // Only PubMed records carry the linked notices. A preprint would look fine.
    if (record.source !== "MED") continue;
    let notices;
    try {
      notices = noticesOf(record);
    } catch {
      continue; // Report this paper as unchecked and keep the other answers.
    }
    for (const kind of ["pmid", "pmcid", "doi"])
      if (typeof record[kind] === "string") {
        const id = kind + ":" + record[kind].toLowerCase();
        found.set(id, [...(found.get(id) ?? []), ...notices]);
      }
  }
  const known = found.get(control)?.map(({ kind }) => kind);
  if (!known?.includes("retraction") || !known.includes("concern"))
    throw new Error("Known retraction missing from the answer");
  return found;
}

/**
 * @param {Source[]} list @param {Request} request @param {Pause} pause
 * @returns {Promise<Map<string, Paper>>}
 */
export async function checkPapers(list, request = fetch, pause = sleep) {
  const ids = [...new Set(list.flatMap(({ url }) => identify(url) ?? []))];
  /** @type {Map<string, Paper>} */
  const papers = new Map();
  for (let start = 0; start < ids.length; start += 25) {
    const batch = ids.slice(start, start + 25);
    const query = new URLSearchParams({
      query: [control, ...batch].map(clause).join(" OR "),
      resultType: "core",
      format: "json",
      pageSize: "100",
    });
    /** @type {Map<string, Notice[]> | undefined} */
    let found;
    let reason = "";
    for (let attempt = 0; attempt < 2 && !found; attempt++) {
      if (attempt) await pause(5000);
      try {
        const response = await request(service + "?" + query, {
          headers,
          signal: AbortSignal.timeout(30_000),
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
        found = readAnswer(await response.json());
      } catch (error) {
        reason = "Europe PMC: " + failure(error);
      }
    }
    for (const id of batch) {
      const notices = found?.get(id);
      papers.set(
        id,
        notices
          ? { notices }
          : {
              unchecked: found
                ? "no readable PubMed record in Europe PMC"
                : reason,
            },
      );
    }
    await pause(1000);
  }
  return papers;
}

/** @param {Source[]} list @param {Map<string, Link>} links @param {Map<string, Paper>} papers */
export function report(list, links, papers) {
  /** @type {Record<string, string[]>} */
  const groups = {
    "Broken links": [],
    Retractions: [],
    "Expressions of concern": [],
    "Corrections, for information": [],
    "Could not check the link": [],
    "Could not check for retraction": [],
    "Not checked for retraction, no PMID, PMCID or DOI in the address": [],
  };
  const heading = {
    retraction: "Retractions",
    concern: "Expressions of concern",
    correction: "Corrections, for information",
  };
  let reached = 0;
  let identified = 0;
  for (const { url, claims: ids } of list) {
    /** @param {string} group @param {string} [detail] */
    const add = (group, detail) => {
      // Details can quote another service. Keep each one on its own line.
      const note = detail ? detail.replace(/\s+/g, " ") + " · " : "";
      groups[group].push(`  ${url}\n    ${note}${ids.join(", ")}`);
    };
    const link = links.get(url) ?? { state: "unknown", detail: "skipped" };
    if (link.state === "broken") add("Broken links", link.detail);
    if (link.state === "unknown") add("Could not check the link", link.detail);
    else reached++;
    const id = identify(url);
    const paper = id ? papers.get(id) : undefined;
    if (paper && "notices" in paper) {
      identified++;
      for (const { kind, detail } of paper.notices) add(heading[kind], detail);
    } else if (id)
      add("Could not check for retraction", paper?.unchecked ?? "skipped");
    else
      add("Not checked for retraction, no PMID, PMCID or DOI in the address");
  }
  const lines = Object.entries(groups)
    .filter(([, items]) => items.length)
    .map(([name, items]) => `${name} (${items.length})\n${items.join("\n")}`);
  lines.push(
    `${list.length} sources: ${reached} links answered, ${identified} papers checked for retraction.`,
  );
  if (!reached) lines.push("FAILED: no link could be checked.");
  if (!identified) lines.push("FAILED: no paper could be checked.");
  return {
    text: lines.join("\n\n"),
    failed:
      !reached ||
      !identified ||
      ["Broken links", "Retractions", "Expressions of concern"].some(
        (name) => groups[name].length > 0,
      ),
  };
}

if (import.meta.main) {
  const [links, papers] = await Promise.all([
    checkLinks(catalog),
    checkPapers(catalog),
  ]);
  const { text: summary, failed } = report(catalog, links, papers);
  console.log(summary);
  if (failed) process.exitCode = 1;
}
