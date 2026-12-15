export type WritingSearchEntry = {
  id: string;
  title: string;
  titleLower: string;
  /** Single-line body text (whitespace collapsed) for snippets. */
  text: string;
  textLower: string;
};

export type HighlightSegment = { text: string; match: boolean };

// All search surfaces share matching and ranking; their data access stays separate.
export const makeSearchEntry = (
  id: string,
  title: string,
  rawText: string,
): WritingSearchEntry => {
  const text = rawText.replace(/\s+/g, " ").trim();
  return {
    id,
    title,
    titleLower: title.toLowerCase(),
    text,
    textLower: text.toLowerCase(),
  };
};

export const parseSearchTerms = (query: string): string[] => [
  ...new Set(query.toLowerCase().split(/\s+/).filter(Boolean)),
];

/** The query as one lowercased phrase, whitespace collapsed the same way
 *  entry text is (makeSearchEntry), so the two can be compared directly. */
const searchPhrase = (query: string) =>
  query.toLowerCase().replace(/\s+/g, " ").trim();

/** Every term must appear in the title or the body (AND across terms). */
export const matchesTerms = (entry: WritingSearchEntry, terms: string[]) =>
  terms.every(
    (term) => entry.titleLower.includes(term) || entry.textLower.includes(term),
  );

/**
 * Filter and order in one move — the search's one opinion about ranking,
 * shared by the editor sidebar and the public reader. Matching is unchanged
 * (every term, substring, title or body); what moves is who stands first:
 * the exact phrase in the title, then the phrase in the body, then every
 * term in the title, then every term spread across the writing. Within a
 * tier the incoming order stands — recency in the editor, the published
 * index's order on a reader page — so ties stay familiar.
 */
export const searchMatcher = (query: string) => {
  const terms = parseSearchTerms(query);
  const phrase = searchPhrase(query);
  return (entry: WritingSearchEntry): number | null => {
    if (!matchesTerms(entry, terms)) return null;
    if (entry.titleLower.includes(phrase)) return 0;
    if (entry.textLower.includes(phrase)) return 1;
    if (terms.every((term) => entry.titleLower.includes(term))) return 2;
    return 3;
  };
};

export const searchWritings = <T extends WritingSearchEntry>(
  entries: T[],
  query: string,
): T[] => {
  if (!query.trim()) return entries;
  const rank = searchMatcher(query);
  const tiers: T[][] = [[], [], [], []];
  for (const entry of entries) {
    const tier = rank(entry);
    if (tier !== null) tiers[tier].push(entry);
  }
  return tiers.flat();
};

export const READER_SEARCH_LIMIT = 100;
export const READER_SEARCH_QUERY_LIMIT = 200;
export const compareSearchResults = (
  a: { rank: number; publishedAt: string; slug: string },
  b: { rank: number; publishedAt: string; slug: string },
) =>
  a.rank - b.rank ||
  b.publishedAt.localeCompare(a.publishedAt) ||
  a.slug.localeCompare(b.slug);

/**
 * Terms for highlighting and snippets: the whole phrase leads a multi-word
 * query. It is then the longest term, so a snippet anchors on a phrase
 * occurrence over any lone word, and the highlight marks it contiguously —
 * the row's evidence is the phrase itself wherever the phrase is why the
 * row ranks high.
 */
export const displayTerms = (query: string): string[] => {
  const terms = parseSearchTerms(query);
  const phrase = searchPhrase(query);
  return terms.length > 1 ? [phrase, ...terms] : terms;
};

export const highlightMatches = (
  text: string,
  terms: string[],
): HighlightSegment[] => {
  if (!text || terms.length === 0) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    for (
      let at = lower.indexOf(term);
      at !== -1;
      at = lower.indexOf(term, at + 1)
    ) {
      ranges.push([at, at + term.length]);
    }
  }
  if (ranges.length === 0) return [{ text, match: false }];
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [ranges[0]];
  for (const [start, end] of ranges.slice(1)) {
    const last = merged[merged.length - 1];
    if (start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), match: false });
    }
    segments.push({ text: text.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), match: false });
  }
  return segments;
};

// The lead is bounded by what a list item can actually show: one truncated
// line in a 248px sidebar column, ~34 characters at 12px. Leading context is
// worth having, but never at the price of pushing the match off the end of
// the line it was re-centered to reach.
const SNIPPET_LEAD = 20; // chars kept before the first match
// The cap hugs the line's real capacity (~34 chars, above) rather than
// riding comfortably over it: find-in-page reads the text the CSS
// truncation clips, and any tail wide enough to hold a whole word is a
// phantom ⌘F match in somebody's browser.
const SNIPPET_LENGTH = 40;
const SNIPPET_SNAP = 8; // max chars to walk forward to a word boundary

/**
 * The head of a string bound for a one-line truncated element — all such an
 * element may put in the DOM. Titles and descriptions need this as much as
 * body previews: find-in-page reads the text the CSS truncation clips, so
 * the string itself must stop where the line does. Narrower lines (graph
 * pills) pass their own cap.
 */
export const clipLine = (text: string, max = SNIPPET_LENGTH): string =>
  text.slice(0, max);

/** A string as this module searches it: lowercased — unless JS lowercasing
 *  changes its length (İ), in which case it is matched as written so
 *  offsets stay true. Shared with the find bars, which match the same way
 *  character-for-character. */
export const searchableText = (text: string) => {
  const lower = text.toLowerCase();
  return lower.length === text.length ? lower : text;
};

/**
 * Re-centers the one-line preview on the match, so it is visible despite CSS
 * truncation. Only the leading side needs an ellipsis.
 *
 * The anchor is the term that proves the match: the longest one the body
 * holds — stopwords are short, discriminating words are not — and among
 * equals the one appearing first. Centering on the first occurrence of any
 * term put "the" on screen for a "the best" search, and a row evidencing
 * only the stopword reads as a false match.
 */
export const buildSnippet = (text: string, terms: string[]): string => {
  const lower = text.toLowerCase();
  let first = -1;
  let anchorLength = 0;
  for (const term of terms) {
    const at = lower.indexOf(term);
    if (at === -1) continue;
    if (
      term.length > anchorLength ||
      (term.length === anchorLength && at < first)
    ) {
      first = at;
      anchorLength = term.length;
    }
  }
  if (first === -1 || first <= SNIPPET_LEAD) return clipLine(text);
  let start = first - SNIPPET_LEAD;
  const space = text.lastIndexOf(" ", start + SNIPPET_SNAP);
  if (space >= start && space < first) start = space + 1;
  return `…${text.slice(start, start + SNIPPET_LENGTH)}`;
};
