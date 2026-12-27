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
        "[line](../src/a.ts#L3-L9) [query](../README.md?plain=1)",
        "[space](<b c.md>) [encoded](b%20c.md) [paren](d_(e).md)",
        "[web](https://example.org/x) [mail](mailto:a@example.org)",
        "[![nested](gone.svg)](gone.md 'title')",
        "[case](../readme.md) [outside](../../README.md)",
        "[fragment](../src/a.ts#name)",
        "",
        "[used]: ./missing.md",
        "[^note]: Footnotes are not links.",
      ].join("\n"),
      "docs/b c.md": "",
      "docs/d_(e).md": "",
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
    ],
  );
});

await test("anchors follow GitHub's heading rules", () => {
  const headings = [
    "# What’s new, in `the_atlas`?",
    "## Cost & tools ##",
    "## See [the _guide_](x.md)",
    "## Étude 2",
    "## Again",
    "## Again",
    "## Again 1",
    "## Again",
  ].join("\n");
  const ids = [
    "whats-new-in-the_atlas",
    "cost--tools",
    "see-the-guide",
    "étude-2",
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

await test("code holds neither links nor headings", () => {
  assert.deepEqual(
    check({
      "x.md": [
        "```sh",
        "# comment",
        "[x](gone.md)",
        "```",
        "Write `[x](gone.md)` or ``[`x`](gone.md)``.",
        "A stray ` mark.",
        "",
        "[`code`](#comment) and ` another.",
      ].join("\n"),
    }),
    ["x.md:8 #comment"],
  );
});
