import type { ReadingSearchResult } from "@writing-system/host/contracts";
import {
  buildSnippet,
  compareSearchResults,
  displayTerms,
  makeSearchEntry,
  READER_SEARCH_LIMIT,
  searchMatcher,
} from "@writing-system/host/search";
import type { DirectoryEntry as WritingIndexEntry } from "@writing-system/host/contracts";

export function readerSearchResults(
  writings: WritingIndexEntry[],
  corpus: Map<string, string> | null,
  query: string,
  privateMatches: ReadingSearchResult[],
) {
  const rank = searchMatcher(query),
    terms = displayTerms(query);
  const bySlug = new Map<
    string,
    ReadingSearchResult & { id: string; description: string; isPaid?: boolean }
  >();
  for (const writing of writings) {
    const entry = makeSearchEntry(
      writing.slug,
      writing.title,
      corpus?.get(writing.slug) ?? writing.description,
    );
    const tier = query.trim() ? rank(entry) : 0;
    if (tier !== null)
      bySlug.set(writing.slug, {
        id: writing.slug,
        slug: writing.slug,
        title: writing.title,
        description: writing.description,
        snippet: query.trim() ? buildSnippet(entry.text, terms) : "",
        rank: tier,
        publishedAt: writing.publishedAt,
        isPaid: writing.isPaid,
      });
  }
  if (!query.trim()) return { items: [...bySlug.values()], truncated: false };
  for (const match of privateMatches) {
    const previous = bySlug.get(match.slug);
    if (!previous || match.rank <= previous.rank)
      bySlug.set(match.slug, {
        ...match,
        id: match.slug,
        description: previous?.description ?? "",
        isPaid: true,
      });
  }
  const results = [...bySlug.values()].sort(compareSearchResults);
  return {
    items: results.slice(0, READER_SEARCH_LIMIT),
    truncated: results.length > READER_SEARCH_LIMIT,
  };
}
