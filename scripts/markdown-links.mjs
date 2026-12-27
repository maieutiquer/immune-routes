import { posix } from "node:path";

const codeSpan = /(?<!`)(`+)(?!`)(?:.|\n(?!\s*\n))*?(?<!`)\1(?!`)/;

/** Blank text but keep line numbers. @param {string} source */
const blank = (source) => source.replace(/[^\n]/g, " ");

/**
 * Match GitHub's IDs for "#" headings, including suffixes for repeated ones.
 * @param {string} source Markdown without fenced code or comments
 */
function anchors(source) {
  /** @type {Map<string, number>} */
  const seen = new Map();
  for (const [, heading = ""] of source.matchAll(
    /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/gm,
  )) {
    const base = heading
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\](?:\([^)]*\)|\[[^\]]*\])/g, "$1")
      // Emphasis loses its underscores. Code keeps them.
      .replace(
        /(`+)(.*?)\1|(?<!\w)(_+)(\S|\S.*?\S)\3(?!\w)/g,
        (_match, _ticks, code, _marks, emphasis) => code ?? emphasis,
      )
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
      paths.add(dir).add(`${dir}/`);
      if (dir === ".") break;
    }
  const documents = new Map(
    files
      .filter((file) => file.endsWith(".md"))
      .map((file) => {
        const source = read(file)
          .replaceAll("\r\n", "\n")
          .replace(
            /^([ \t]*)(`{3,}|~{3,})[^`\n]*\n(?:[^]*?\n)??[ \t]*\2[`~]*[ \t]*$/gm,
            blank,
          )
          .replace(
            new RegExp(`${codeSpan.source}|<!--[^]*?-->`, "g"),
            (match) => (match.startsWith("<") ? blank(match) : match),
          );
        return [file, { source, ids: anchors(source) }];
      }),
  );

  /** @param {string} file @param {string} link */
  const resolves = (file, link) => {
    const [, target = "", query, fragment = ""] =
      /^([^?#]*)(\?[^#]*)?(?:#(.*))?$/.exec(link) ?? [];
    let path, hash;
    try {
      path = decodeURIComponent(target);
      hash = decodeURIComponent(fragment);
    } catch {
      return false;
    }
    // GitHub reads a leading slash as the repository root.
    const resolved = !path
      ? file
      : path.startsWith("/")
        ? posix.join(".", path)
        : posix.join(posix.dirname(file), path);
    if (!paths.has(resolved)) return false;
    if (!hash) return true;
    // The ?plain=1 view has line numbers instead of headings.
    const ids = query ? undefined : documents.get(resolved)?.ids;
    return ids ? ids.has(hash) : /^L\d+(?:-L\d+)?$/.test(hash);
  };

  const broken = [];
  for (const [file, { source }] of documents) {
    const prose = source.replace(new RegExp(codeSpan, "g"), blank);
    for (const match of prose.matchAll(
      /(?:\]\(\s*|^(?: {0,3}>)* {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*\n?[ \t]*(?=(?:<[^>\n]*>|\S+)[ \t]*(?:["'(].*)?$))(?:<([^>\n]*)>|((?:[^\s()]|\([^\s()]*\))+))/gm,
    )) {
      const link = match[1] ?? match[2] ?? "";
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(link)) continue;
      if (!resolves(file, link)) {
        const line = prose.slice(0, match.index).split("\n").length;
        broken.push(`${file}:${line} ${link}`);
      }
    }
  }
  return broken;
}
