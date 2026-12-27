import { posix } from "node:path";

/**
 * Match GitHub's heading IDs, including suffixes for repeated headings.
 * @param {string} source Markdown without fenced code
 */
function anchors(source) {
  /** @type {Map<string, number>} */
  const seen = new Map();
  for (const [, heading = ""] of source.matchAll(
    /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/gm,
  )) {
    const base = heading
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/(?<!\w)(_+)(\S|\S.*?\S)\1(?!\w)/g, "$2")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{Nd}\p{Pc}\- ]/gu, "")
      .replaceAll(" ", "-");
    let id = base;
    let count = seen.get(base) ?? 0;
    while (seen.has(id)) id = `${base}-${++count}`;
    seen.set(base, count);
    seen.set(id, seen.get(id) ?? 0);
  }
  return new Set(seen.keys());
}

/**
 * Find relative links and heading anchors that GitHub cannot resolve.
 * @param {string[]} files Every repository path, with "/" separators
 * @param {(file: string) => string} read
 */
export function brokenLinks(files, read) {
  // Compare with Git's paths. A case-insensitive disk would hide a mistake.
  const paths = new Set(files);
  for (const file of files)
    for (let dir = posix.dirname(file); ; dir = posix.dirname(dir)) {
      paths.add(dir);
      if (dir === ".") break;
    }
  const documents = new Map(
    files
      .filter((file) => file.endsWith(".md"))
      .map((file) => {
        const source = read(file).replace(
          /^([ \t]*)(`{3,}|~{3,})[^`\n]*\n(?:[^]*?\n)??[ \t]*\2[`~]*[ \t]*$/gm,
          (block) => block.replace(/[^\n]/g, ""),
        );
        return [file, { source, ids: anchors(source) }];
      }),
  );

  const broken = [];
  for (const [file, { source }] of documents) {
    const prose = source.replace(
      /(?<!`)(`+)(?!`)(?:.|\n(?!\s*\n))*?(?<!`)\1(?!`)/g,
      (code) => code.replace(/[^\n]/g, " "),
    );
    for (const match of prose.matchAll(
      /(?:\]\(\s*|^ {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*)(?:<([^>\n]*)>|((?:[^\s()]|\([^\s()]*\))+))/gm,
    )) {
      const link = match[1] ?? match[2] ?? "";
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(link)) continue;
      const [target = "", hash] = decodeURI(link).split("#", 2);
      const path = target.split("?", 1)[0] ?? "";
      const resolved = !path
        ? file
        : path.startsWith("/")
          ? posix.join(".", path)
          : posix.join(posix.dirname(file), path);
      const ids = documents.get(resolved)?.ids;
      if (
        !paths.has(resolved.replace(/(?<=.)\/$/, "")) ||
        (hash && !(ids ? ids.has(hash) : /^L\d+(?:-L\d+)?$/.test(hash)))
      ) {
        const line = prose.slice(0, match.index).split("\n").length;
        broken.push(`${file}:${line} ${link}`);
      }
    }
  }
  return broken;
}
