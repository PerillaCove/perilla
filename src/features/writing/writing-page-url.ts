/**
 * What counts as a URL of one of our own writing pages, and its canonical
 * form. One home for that knowledge: connection derivation recognizes our
 * pages through it, and URL normalization repairs links to them with it.
 * Dependency-free on purpose — the editor's URL validation and the article
 * model both sit downstream.
 */

/**
 * A published writing's page. Trailing slashes are tolerated in any number:
 * doubled slashes reached documents inside hand-pasted links, and the page
 * such a URL means is unambiguous — recognition accepts them, and
 * canonicalWritingPageUrl repairs them.
 */
const WRITING_PAGE_PATH = /^\/writing\/([a-z0-9]+(?:-[a-z0-9]+)*)\/*$/;

const parseSiteUrl = (url: string): URL | null => {
  if (!url.trim() || /\s/.test(url.trim())) return null;
  try {
    const origin = globalThis.location?.origin ?? "https://localhost";
    const parsed = new URL(url, origin);
    return parsed.origin === origin &&
      ["https:", "http:"].includes(parsed.protocol)
      ? parsed
      : null;
  } catch {
    return null;
  }
};
export const isSiteUrl = (url: string): boolean => parseSiteUrl(url) !== null;

const parseWritingPageUrl = (
  url: string,
): { slug: string; parsed: URL } | null => {
  const parsed = parseSiteUrl(url);
  if (!parsed) return null;
  const match = WRITING_PAGE_PATH.exec(parsed.pathname);
  return match ? { slug: match[1], parsed } : null;
};

/** Where a hyperlink to one of our pages points: the writing, and the anchor in it if any. */
export type WritingPageTarget = { slug: string; anchor: string | null };

/**
 * A URL fragment read exactly as a browser reads it — percent-decoded when
 * it decodes, kept verbatim when it does not — or null when there is none.
 */
const fragmentAnchor = (hash: string): string | null => {
  const raw = hash.slice(1);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

/**
 * The writing page behind a hyperlink to one of our own pages, or null for
 * every other URL. This is what makes an ordinary link into a connection:
 * the slug names the writing, and a fragment names the place in it the
 * browser would land on — the one home for recognizing a link into a
 * heading. Whether that fragment is a heading is each surface's exact match
 * against the writing's own anchors; a fragment that names none points at
 * the writing as a whole. Queries are ignored.
 */
export const writingPageFromUrl = (url: string): WritingPageTarget | null => {
  const page = parseWritingPageUrl(url);
  return page
    ? { slug: page.slug, anchor: fragmentAnchor(page.parsed.hash) }
    : null;
};

export const canonicalWritingPageUrl = (url: string): string | null => {
  const page = parseWritingPageUrl(url);
  if (!page) return null;
  const { search, hash } = page.parsed;
  return `${page.parsed.origin}/writing/${page.slug}/${search}${hash}`;
};

/** The query reaches card crawlers; the fragment still lands readers at the heading. */
export const headingShareUrl = (
  canonicalUrl: string,
  anchor: string,
): string => {
  const encoded = encodeURIComponent(anchor);
  return `${canonicalUrl}?section=${encoded}#${encoded}`;
};

export const writingUrl = (slug: string) =>
  `${location.origin}/writing/${slug}/`;
