import { searchableText } from "./editor/writing-search";

/** Literal, non-overlapping matches in one uninterrupted run of text.
 * Both surfaces retain their own boundaries and node identities. Since
 * endpoints arrive in order, resolving them visits each piece just once. */
export function* findRunMatches<T extends { text: string }>(
  pieces: readonly T[],
  queryLower: string,
) {
  if (!queryLower) return;
  const run = pieces.filter((piece) => piece.text.length > 0);
  const joined = run.map((piece) => searchableText(piece.text)).join("");
  let index = 0;
  let consumed = 0;
  const point = (offset: number, end: boolean) => {
    while (index < run.length - 1) {
      const boundary = consumed + run[index].text.length;
      if (offset < boundary || (end && offset === boundary)) break;
      consumed = boundary;
      index++;
    }
    return { piece: run[index], offset: offset - consumed };
  };
  for (
    let at = joined.indexOf(queryLower);
    at !== -1;
    at = joined.indexOf(queryLower, at + queryLower.length)
  ) {
    yield {
      start: point(at, false),
      end: point(at + queryLower.length, true),
    };
  }
}
