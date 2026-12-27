import assert from "node:assert/strict";
import test from "node:test";

import { brokenLinks } from "./markdown-links.mjs";

/** @param {Record<string, string>} files */
const check = (files) =>
  brokenLinks(Object.keys(files), (file) => files[file] ?? "");

await test("relative links must name an existing file or directory", () => {
  assert.deepEqual(
    check({
      "docs/a.md": [
        "[up](../README.md) [dir](../src/) [root](/src/a.ts) [self](a.md)",
        "[line](../src/a.ts#L3-L9) [query](../README.md?plain=1#L2)",
        "[space](<b c.md>) [encoded](b%20c.md) [paren](d_(e).md)",
        "[web](https://example.org/x) [mail](mailto:a@example.org)",
        "[![nested](gone.svg)](gone.md 'title')",
        "[case](../readme.md) [outside](../../README.md)",
        "[fragment](../src/a.ts#name)",
        "",
        "[used]: ./missing.md",
        "[^note]: Footnotes are not links.",
        "[malformed](100%.md) [hash in name](e%23f.md)",
        "[next line]:",
        "  gone-too.md",
        "[Status]: This is a sentence.",
        "> [quoted]: gone-as-well.md",
        "[file](../README.md/) [two hashes](../src/a.ts#L1#L2)",
      ].join("\n"),
      "docs/b c.md": "",
      "docs/d_(e).md": "",
      "docs/e#f.md": "",
      "README.md": "",
      "src/a.ts": "",
    }),
    [
      "docs/a.md:5 gone.svg",
      "docs/a.md:5 gone.md",
      "docs/a.md:6 ../readme.md",
      "docs/a.md:6 ../../README.md",
      "docs/a.md:7 ../src/a.ts#name",
      "docs/a.md:9 ./missing.md",
      "docs/a.md:11 100%.md",
      "docs/a.md:12 gone-too.md",
      "docs/a.md:15 gone-as-well.md",
      "docs/a.md:16 ../README.md/",
      "docs/a.md:16 ../src/a.ts#L1#L2",
    ],
  );
});

await test("anchors follow GitHub's heading rules", () => {
  const headings = [
    "# What’s new, in `the_atlas`?",
    "## Cost & tools ##",
    "## See [the _guide_](x.md)",
    "## See [another][ref]",
    "## Étude 2",
    "## Use `__init__` _now_",
    "## Again",
    "## Again",
    "## Again 1",
    "## Again",
  ].join("\n");
  const ids = [
    "whats-new-in-the_atlas",
    "cost--tools",
    "see-the-guide",
    "see-another",
    "étude-2",
    "use-__init__-now",
    "%C3%A9tude-2",
    "again",
    "again-1",
    "again-1-1",
    "again-2",
  ];
  const link = (/** @type {string} */ id) => `[x](x.md#${id})`;
  assert.deepEqual(
    check({ "x.md": headings, "y.md": ids.map(link).join("\n") }),
    [],
  );
  assert.deepEqual(
    check({
      "x.md": headings,
      "y.md": ["Again", "again-3", "what’s-new"].map(link).join("\n"),
    }),
    ["y.md:1 x.md#Again", "y.md:2 x.md#again-3", "y.md:3 x.md#what’s-new"],
  );
});

await test("code and comments hold neither links nor headings", () => {
  assert.deepEqual(
    check({
      "x.md": [
        "```sh",
        "# comment",
        "[x](gone.md)",
        "```",
        "<!-- [draft](gone.md)",
        "# hidden",
        "--> `<!--` [x](#hidden)",
        "Write `[x](gone.md)` or ``[`x`](gone.md)``.",
        "A stray ` mark.",
        "",
        "[`code`](#comment) and ` another.",
      ].join("\r\n"),
    }),
    ["x.md:7 #hidden", "x.md:11 #comment"],
  );
});
