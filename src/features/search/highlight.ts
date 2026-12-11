export type HighlightPart = { text: string; match: boolean };

const WORD_START = /(^|[\s\-_,.;:!?&/()'"+*|])(?=\S)/g;

/**
 * Splits `value` into runs, marking the start of each word that a word of
 * `term` begins — the same rule search matches by, so the bold part is why
 * the result is there. "ice" marks "Ice" in "Vanilla Ice Cream", nothing in "Rice".
 */
export function highlightParts(value: string, term: string): HighlightPart[] {
  const wanted = term.toLowerCase().split(/\s+/).filter(Boolean);
  const lower = value.toLowerCase();
  const marked = new Array<boolean>(value.length).fill(false);

  if (wanted.length > 0) {
    for (const found of lower.matchAll(WORD_START)) {
      const start = (found.index ?? 0) + found[1].length;
      const longest = Math.max(0, ...wanted.filter(part => lower.startsWith(part, start)).map(part => part.length));
      for (let i = start; i < start + longest; i += 1) {
        marked[i] = true;
      }
    }
  }

  const parts: HighlightPart[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const last = parts[parts.length - 1];
    if (last && last.match === marked[i]) {
      last.text += value[i];
    } else {
      parts.push({ text: value[i], match: marked[i] });
    }
  }
  return parts.length > 0 ? parts : [{ text: value, match: false }];
}
