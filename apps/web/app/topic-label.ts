// Compact forms keep the label on the same side of the connection as the
// artwork. The full title is available to screen readers and on selection.
const shortTitles: Record<string, string> = {
  scid: "SCID",
  cdc1: "cDC1",
  cdc2: "cDC2",
  pdc: "Plasmacytoid DC",
  ilc1: "ILC1",
  ilc2: "ILC2",
  ilc3: "ILC3",
  "double-positive": "CD4+ CD8+ thymocyte",
  tfh: "Follicular helper T cell",
  fdc: "Follicular DC",
  "secondary-deficiency": "Acquired immune deficiency",
};
export function shortTitle(id: string, title: string) {
  return shortTitles[id] ?? title;
}

function fill(words: string[], limit: number) {
  const result: string[] = [];
  for (const word of words) {
    const line = result.at(-1);
    if (line && line.length + word.length + 1 <= limit)
      result[result.length - 1] = line + " " + word;
    else result.push(word);
  }
  return result;
}

// Balance the lines, so a short word is not left alone on the last one.
export function wrap(text: string, limit: number) {
  const words = text.split(" ");
  let result = fill(words, limit);
  for (let width = limit - 1; width > 0; width--) {
    const next = fill(words, width);
    if (next.length > result.length) break;
    result = next;
  }
  return result;
}
