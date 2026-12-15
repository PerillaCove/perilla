/**
 * Find within a published writing — the reader's twin of the editor's find
 * bar. ⌘F on a
 * published page means "where does this piece say it", and the browser's
 * own find reads the whole page — the world's list, the graph's pills —
 * so the reader takes the keystroke and answers from the article.
 *
 * The article here is rendered DOM, not an editor document, so matching
 * walks its text nodes; the contract is the editor's: the literal phrase,
 * case-insensitive, crossing inline formatting the way the eye reads,
 * never crossing a block or a math island. One walk yields the ranges that
 * both the count and the highlights stand on.
 *
 * Highlights go through the CSS Custom Highlight API — ranges the browser
 * paints without the DOM changing, which matters twice over: the article
 * is React-rendered and must not be mutated under React, and clearing a
 * search must leave no trace. Where the API is missing the bar still
 * counts and travels; only the paint is absent.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { findRunMatches } from "../features/writing/find-run-matches";
import { useFindHighlights } from "../features/writing/use-find-highlights";
import { scrollToRange } from "../features/writing/scroll-to-element";

/** A text node inside one uninterrupted run of readable text. */
type RunPiece = { node: Text; text: string };

/** Tags that end one readable run and start another — a phrase never
 *  crosses them, exactly as the eye never reads across a block break. */
const BLOCK_TAGS = new Set([
  "ARTICLE",
  "ASIDE",
  "BLOCKQUOTE",
  "BR",
  "DD",
  "DIV",
  "DL",
  "DT",
  "FIGCAPTION",
  "FIGURE",
  "FOOTER",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HEADER",
  "HR",
  "LI",
  "MAIN",
  "NAV",
  "OL",
  "P",
  "PRE",
  "SECTION",
  "TABLE",
  "TBODY",
  "TD",
  "TFOOT",
  "TH",
  "THEAD",
  "TR",
  "UL",
]);

/** Islands the search neither enters nor bridges: typeset math (the
 *  editor's find keeps the same rule), whatever the page hides from
 *  assistive readers, and elements with no readable text at all. */
const isIsland = (element: Element) =>
  element.classList.contains("katex") ||
  element.getAttribute("aria-hidden") === "true" ||
  element.tagName === "SCRIPT" ||
  element.tagName === "STYLE" ||
  element.tagName === "IFRAME";

/** Every match in the article, in document order, as live DOM ranges. */
export const findArticleMatches = (root: Element, query: string): Range[] => {
  const queryLower = query.toLowerCase();
  if (!queryLower) return [];

  const runs: RunPiece[][] = [[]];
  const closeRun = () => {
    if (runs[runs.length - 1].length > 0) runs.push([]);
  };
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node as Text).data;
      if (text) runs[runs.length - 1].push({ node: node as Text, text });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as Element;
    if (isIsland(element)) {
      closeRun();
      return;
    }
    const isBlock = BLOCK_TAGS.has(element.tagName);
    if (isBlock) closeRun();
    element.childNodes.forEach(walk);
    if (isBlock) closeRun();
  };
  walk(root);

  const document = root.ownerDocument;
  const ranges: Range[] = [];
  for (const pieces of runs) {
    for (const { start, end } of findRunMatches(pieces, queryLower)) {
      const range = document.createRange();
      range.setStart(start.piece.node, start.offset);
      range.setEnd(end.piece.node, end.offset);
      ranges.push(range);
    }
  }
  return ranges;
};

/**
 * The find state a published page holds — the reader-side counterpart of
 * WritingEditor's wiring, shaped for the FindInNoteBar it shares with the
 * editor. `slug` names the open writing so a client-side navigation, which
 * replaces the article's DOM, recomputes against the new one.
 */
export const useReaderFind = (
  articleRef: RefObject<HTMLElement | null>,
  slug: string,
) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Recomputed after commit, never during render: a client-side navigation
  // swaps the article's DOM, and the walk must see the one that landed.
  const [matches, setMatches] = useState<Range[]>([]);
  useEffect(() => {
    setMatches(
      open && articleRef.current
        ? findArticleMatches(articleRef.current, query)
        : [],
    );
  }, [articleRef, open, query, slug]);
  const activeIndex = Math.min(index, Math.max(matches.length - 1, 0));
  const activeMatch = matches[activeIndex] ?? null;

  const step = useCallback(
    (delta: 1 | -1) => {
      setIndex((current) => {
        if (matches.length === 0) return current;
        const clamped = Math.min(current, matches.length - 1);
        return (clamped + delta + matches.length) % matches.length;
      });
    },
    [matches.length],
  );

  const openFind = useCallback(() => {
    setOpen(true);
    // The timeout lets the bar mount first; focus once it exists.
    window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
  }, []);

  // The query survives a close — reopening offers it selected, the way
  // every native bar does (and the editor's, find-in-note.ts).
  const close = useCallback(() => {
    setOpen(false);
    setIndex(0);
  }, []);

  useFindHighlights(matches, activeMatch);

  // The DOM walk commits after a query or article change. Travel must use
  // that committed range, not the previous query's range in the first effect.
  useEffect(() => {
    if (open && activeMatch) return scrollToRange(activeMatch);
  }, [activeMatch, open]);

  // The keystrokes: ⌘F opens, ⌘G steps, as the native bar taught.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (event.key === "f") {
        event.preventDefault();
        openFind();
      }
      if (event.key === "g" && open) {
        event.preventDefault();
        step(event.shiftKey ? -1 : 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, openFind, step]);

  return {
    activeIndex,
    close,
    inputRef,
    open,
    query,
    setQuery: (next: string) => {
      setQuery(next);
      setIndex(0);
    },
    step,
    total: matches.length,
  };
};
