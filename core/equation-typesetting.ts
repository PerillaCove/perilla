/**
 * Typesetting without owning the KaTeX import. WritingArticle must render
 * synchronously — the publish-time SSR is a one-shot render that cannot
 * pause — so the component cannot fetch code itself. Instead it typesets
 * through this registry, and each surface supplies KaTeX the way that
 * suits its economics:
 *
 *   - Publish SSR: a static import in src/reader/article-ssr.tsx — bundled
 *     into the artifact, where size costs nothing.
 *   - The editor app: a static import beside the equation plugins — KaTeX
 *     already rides the lazy writings chunk.
 *   - The reader: fetched on demand (src/reader/reader-katex.ts), only for
 *     documents that contain equations — the embeds' bargain, "a page only
 *     downloads what it contains", applied to mathematics.
 *
 * A surface that renders math without supplying KaTeX gets the escaped TeX
 * source — the words survive; nothing unrendered can become live markup.
 */

import type katex from "katex";
type Katex = typeof katex;

let registered: Katex | null = null;

export const registerKatex = (module: Katex): void => {
  registered = module;
};

export const katexRegistered = (): boolean => registered !== null;

const escapedTexSource = (texExpression: string): string =>
  `<code>${texExpression.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</code>`;

/**
 * An expression's markup never changes, so each is typeset once for the
 * module's lifetime, not once per mounted component — reopening a writing
 * with a thousand equations must not run KaTeX a thousand times again.
 * Editing TeX streams half-typed expressions through here, so the cache is
 * capped; wholesale clearing is fine because refilling is exactly one
 * typeset per live expression. Only real KaTeX output is cached — the
 * degraded fallback would otherwise survive KaTeX's later arrival.
 */
const MAX_CACHED_EXPRESSIONS = 4096;
const typeset = new Map<string, string>();
const expressionKey = (tex: string, display: boolean) =>
  `${display ? "D" : "I"}${tex}`;

export const typesetTexToHtml = (
  texExpression: string,
  displayMode: boolean,
): string => {
  if (!registered) return escapedTexSource(texExpression);
  const key = expressionKey(texExpression, displayMode);
  const cached = typeset.get(key);
  if (cached !== undefined) return cached;
  try {
    const html = registered.renderToString(texExpression, {
      displayMode,
      throwOnError: false,
    });
    if (typeset.size >= MAX_CACHED_EXPRESSIONS) typeset.clear();
    typeset.set(key, html);
    return html;
  } catch {
    return escapedTexSource(texExpression);
  }
};
