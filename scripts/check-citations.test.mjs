import assert from "node:assert/strict";
import test from "node:test";

import { allClaims } from "../apps/web/app/claims.ts";
import {
  catalog,
  checkLinks,
  checkPapers,
  identify,
  report,
  sources,
} from "./check-citations.mjs";

const pubmed = "https://pubmed.ncbi.nlm.nih.gov/";
const book = "https://www.ncbi.nlm.nih.gov/sites/books/NBK27142/";
const pause = () => Promise.resolve();

// Trimmed from a Europe PMC answer recorded on 27 December 2026.
const control = {
  source: "MED",
  pmid: "9500320",
  doi: "10.1016/s0140-6736(97)11096-0",
  pubTypeList: { pubType: ["Retracted Publication", "Journal Article"] },
  commentCorrectionList: {
    commentCorrection: [
      { id: "9500313", type: "Comment in", reference: "Lancet. 1998" },
      { id: "20137807", type: "Retraction in", reference: "Lancet. 2010" },
      { id: "21971344", type: "Expression of concern in", reference: "Eur J" },
    ],
  },
};

/** @param {string} pmid @param {string[]} types @param {string[]} [pubType] */
const record = (pmid, types, pubType = ["Journal Article"]) => ({
  source: "MED",
  pmid,
  pubTypeList: { pubType },
  commentCorrectionList: types.length
    ? {
        commentCorrection: types.map((type) => ({
          id: "1",
          type,
          reference: "Journal. 2020",
        })),
      }
    : null,
});

/** @param {unknown[]} result */
const answering = (result) => () =>
  Promise.resolve(Response.json({ resultList: { result } }));

/** @param {string[]} urls */
const list = (...urls) => urls.map((url, i) => ({ url, claims: ["C-" + i] }));

const page = () => Promise.resolve(new Response("<title>A page</title>"));

await test("every claim in the atlas is covered and shared sources are asked once", () => {
  assert.deepEqual(
    new Set(catalog.flatMap(({ claims }) => claims)),
    new Set(Object.keys(allClaims)),
  );
  // A stray percent sign should fail here, not in the weekly run.
  for (const { url } of catalog) assert.doesNotThrow(() => identify(url), url);
  assert.deepEqual(sources({ "C-1": { url: book }, "C-2": { url: book } }), [
    { url: book, claims: ["C-1", "C-2"] },
  ]);
});

await test("an identifier is read only from an address that states one", () => {
  for (const [url, id] of [
    [pubmed + "21115333/", "pmid:21115333"],
    ["https://pmc.ncbi.nlm.nih.gov/articles/PMC7789254/", "pmcid:pmc7789254"],
    ["https://www.nature.com/articles/314537a0", "doi:10.1038/314537a0"],
    [
      "https://www.frontiersin.org/journals/immunology/articles/10.3389/fimmu.2018.01478/full",
      "doi:10.3389/fimmu.2018.01478",
    ],
    [
      "https://journals.plos.org/plosbiology/article?id=10.1371/journal.pbio.0030150",
      "doi:10.1371/journal.pbio.0030150",
    ],
    ["https://doi.org/10.1155/2022/1254367", "doi:10.1155/2022/1254367"],
    [
      "https://example.org/article/10.1016/S0140-6736%2897%2911096-0?id=2",
      "doi:10.1016/s0140-6736(97)11096-0",
    ],
    [book, undefined],
    ["https://rupress.org/jem/article/208/1/167/40771/Title", undefined],
  ])
    assert.equal(identify(String(url)), id);
});

await test("only a missing page is broken, and a page for robots proves nothing", async () => {
  /** @type {Record<string, () => Response>} */
  const answers = {
    "https://a.test/": () => new Response("<title>A page</title>"),
    "https://b.test/": () => new Response("", { status: 404 }),
    "https://c.test/": () => new Response("", { status: 410 }),
    "https://d.test/": () => new Response("", { status: 403 }),
    "https://e.test/": () => new Response("", { status: 429 }),
    "https://f.test/": () => new Response("", { status: 503 }),
    "https://g.test/": () => new Response("", { status: 203 }),
    "https://h.test/": () =>
      new Response("<title>Checking your browser - reCAPTCHA</title>"),
    "https://j.test/": () => new Response("<title>Are you a robot?</title>"),
    "https://k.test/": () => new Response("<title>Human Verification</title>"),
    "https://i.test/": () => {
      throw new DOMException("Timed out", "TimeoutError");
    },
    "https://www.cancer.gov/publications/dictionaries/cancer-terms/def/x": () =>
      new Response("<title>A page</title>"),
  };
  /** @type {string[]} */
  const asked = [];
  const links = await checkLinks(
    list(...Object.keys(answers)),
    async (url) => {
      asked.push(url);
      return answers[url]();
    },
    pause,
  );
  assert.deepEqual(
    Object.keys(answers).map((url) => links.get(url)?.state),
    ["ok", "broken", "broken", ...Array(9).fill("unknown")],
  );
  assert.equal(links.get("https://i.test/")?.detail, "timeout");
  const requests = (/** @type {string} */ url) =>
    asked.filter((item) => item === url).length;
  assert.equal(requests("https://b.test/"), 2, "confirm before reporting");
  assert.equal(requests("https://d.test/"), 1, "leave a site that says no");
  assert.equal(requests("https://f.test/"), 2);
});

await test("a site receives one request at a time and recovers on the retry", async () => {
  let open = 0;
  let calls = 0;
  const links = await checkLinks(
    list("https://www.a.test/1", "https://b.a.test/2", "https://a.test/3"),
    async () => {
      assert.equal(++open, 1);
      await new Promise((resolve) => setImmediate(resolve));
      open--;
      return ++calls === 1 ? new Response("", { status: 404 }) : page();
    },
    pause,
  );
  assert.equal(calls, 4);
  assert.ok([...links.values()].every(({ state }) => state === "ok"));
});

await test("retractions, concerns and corrections stay apart", async () => {
  const items = list(
    ...["1", "2", "3", "4", "5", "6", "7", "8"].map((id) => pubmed + id),
  );
  const papers = await checkPapers(
    items,
    answering([
      control,
      record("1", ["Retraction in"]),
      record("2", ["Expression of concern in", "Comment in"]),
      record("3", ["Erratum in"]),
      // This record is the notice that retracts another paper.
      record("4", ["Retraction of", "Erratum for"]),
      record("5", [], ["Retracted Publication"]),
      { source: "MED", pmid: "6" },
      {
        ...record("8", ["x"]),
        commentCorrectionList: { commentCorrection: [{}] },
      },
      { ...record("7", []), source: "PPR" },
    ]),
    pause,
  );
  const kinds = [...papers.values()].map((paper) =>
    "notices" in paper
      ? paper.notices.map(({ kind }) => kind)
      : paper.unchecked,
  );
  assert.deepEqual(kinds, [
    ["retraction"],
    ["concern"],
    ["correction"],
    [],
    ["retraction"],
    "no readable PubMed record in Europe PMC",
    "no readable PubMed record in Europe PMC",
    "no readable PubMed record in Europe PMC",
  ]);
});

await test("every identifier is asked for and matched, across batches and a retry", async () => {
  const items = list(
    "https://pmc.ncbi.nlm.nih.gov/articles/PMC77/",
    "https://doi.org/10.1000/Ab/c",
    ...Array.from({ length: 25 }, (_, i) => pubmed + (100 + i)),
  );
  /** @type {string[]} */
  const queries = [];
  const papers = await checkPapers(
    items,
    async (url, { headers, signal }) => {
      assert.deepEqual(headers, { "User-Agent": "citation-link-check/1.0" });
      assert.ok(signal);
      const query = String(new URL(url).searchParams.get("query"));
      queries.push(query);
      if (queries.length === 1) return new Response("", { status: 503 });
      const result = [
        control,
        { ...record("8", ["Retraction in"]), pmcid: "PMC77" },
        { ...record("9", ["Erratum in"]), doi: "10.1000/aB/C" },
        ...[...query.matchAll(/EXT_ID:(1\d\d) /g)].map(([, id]) =>
          record(id, []),
        ),
      ];
      return answering(result)();
    },
    pause,
  );
  assert.equal(queries.length, 3);
  assert.equal(queries[0], queries[1]);
  assert.match(
    queries[0],
    /^\(EXT_ID:9500320 AND SRC:MED\) OR PMCID:PMC77 OR DOI:"10\.1000\/ab\/c" OR \(EXT_ID:100 AND SRC:MED\)/,
  );
  assert.match(queries[2], /^\(EXT_ID:9500320 /);
  assert.equal(papers.size, 27);
  assert.ok([...papers.values()].every((paper) => "notices" in paper));
  assert.match(JSON.stringify(papers.get("pmcid:pmc77")), /retraction/);
  assert.match(JSON.stringify(papers.get("doi:10.1000/ab/c")), /correction/);
});

await test("an answer without the known retraction clears nothing", async () => {
  const items = list(pubmed + "1");
  for (const result of [
    [record("1", [])],
    [record("9500320", ["Retraction in"]), record("1", [])],
    [record("9500320", ["Expression of concern in"]), record("1", [])],
    [control, { source: "MED", pmid: "1" }],
  ]) {
    const papers = await checkPapers(items, answering(result), pause);
    assert.match(JSON.stringify(papers.get("pmid:1")), /unchecked/);
  }
});

await test("only broken links and serious notices fail, unless nothing was checked", async () => {
  const items = list(pubmed + "1", book);
  /** @param {string[]} types @param {number} status */
  const run = async (types, status) => {
    const links = await checkLinks(
      items,
      async (url) => (url === book ? new Response("", { status }) : page()),
      pause,
    );
    const papers = await checkPapers(
      items,
      answering([control, record("1", types)]),
      pause,
    );
    return report(items, links, papers);
  };
  const fine = await run(["Erratum in"], 403);
  assert.equal(fine.failed, false);
  assert.match(fine.text, /Corrections, for information \(1\)/);
  assert.match(
    fine.text,
    /Could not check the link \(1\)\n.+\n +HTTP 403 · C-1/,
  );
  assert.match(fine.text, /Not checked for retraction, .+ \(1\)\n.+NBK27142/);

  const broken = await run([], 404);
  assert.equal(broken.failed, true);
  assert.match(broken.text, /Broken links \(1\)\n.+\n +HTTP 404 · C-1/);
  for (const type of ["Retraction in", "Expression of concern in"])
    assert.equal((await run([type], 200)).failed, true);

  const down = async () => new Response("", { status: 503 });
  const links = await checkLinks(items, page, pause);
  const papers = await checkPapers(
    items,
    answering([control, record("1", [])]),
    pause,
  );
  assert.equal(report(items, links, papers).failed, false);
  const noLinks = report(items, await checkLinks(items, down, pause), papers);
  assert.equal(noLinks.failed, true);
  assert.match(noLinks.text, /no link could be checked/);
  const noPapers = report(items, links, await checkPapers(items, down, pause));
  assert.equal(noPapers.failed, true);
  assert.match(
    noPapers.text,
    /Could not check for retraction \(1\)\n.+\n.+HTTP 503 · C-0/,
  );
});
