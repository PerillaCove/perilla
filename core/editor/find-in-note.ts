/**
 * Find within the open writing. ⌘F belongs to the note, not the page: the
 * browser's own find reads the whole app — sidebar previews, panel labels,
 * every other writing's row — when what a writer means is "where does this
 * writing say it". So the editor takes the keystroke and answers from the
 * document itself.
 *
 * The matching is pure and lives here, apart from any rendering: one walk
 * per top-level block yields the leaf-accurate ranges that both the
 * highlights and the travel-to-match stand on, so what
 * is highlighted and what is counted can never disagree.
 *
 * Matching is what the native find bar taught every hand: the query as one
 * literal string — case-insensitive, substring-level, spaces and word order
 * included, never split into terms. (The search across writings splits and
 * ranks instead — writing-search.ts — because it answers "which notes",
 * not "where here".) A match may cross mark and inline boundaries the way the eye
 * reads across them, but never a textless inline island (an equation, a
 * reference pill): words on either side of one read as separated, so they
 * are searched as separate runs.
 */

import type { TRange } from "platejs";
import type { WritingValue } from "./writing-types";
import { findRunMatches } from "../find-run-matches";

type Block = WritingValue[number];
type InlineNode = { text?: unknown; children?: InlineNode[] };

export type NoteMatch = {
  /** Top-level index of the block holding the match — what reveal needs. */
  blockIndex: number;
  range: TRange;
};

/** A text leaf, addressed and measured, inside one uninterrupted run. */
type RunLeaf = { path: number[]; text: string };

const nodeText = (node: InlineNode): string =>
  typeof node.text === "string"
    ? node.text
    : (node.children ?? []).map(nodeText).join("");

/**
 * The block's text as searchable runs. Walking flattens nested inlines into
 * their leaves; an element with no text at all closes the current run — it
 * is a rendered island the query must not silently bridge.
 */
const blockRuns = (block: Block, blockIndex: number): RunLeaf[][] => {
  const runs: RunLeaf[][] = [[]];
  const walk = (node: InlineNode, path: number[]) => {
    if (typeof node.text === "string") {
      runs[runs.length - 1].push({ path, text: node.text });
      return;
    }
    if (!node.children) return;
    if (nodeText(node) === "" && path.length > 1) {
      runs.push([]);
      return;
    }
    node.children.forEach((child, index) => walk(child, [...path, index]));
  };
  walk(block as InlineNode, [blockIndex]);
  return runs;
};

export const blockMatchRanges = (
  block: Block,
  blockIndex: number,
  queryLower: string,
): TRange[] => {
  if (!queryLower) return [];
  const ranges: TRange[] = [];
  for (const leaves of blockRuns(block, blockIndex)) {
    for (const { start, end } of findRunMatches(leaves, queryLower)) {
      ranges.push({
        anchor: { path: start.piece.path, offset: start.offset },
        focus: { path: end.piece.path, offset: end.offset },
      });
    }
  }
  return ranges;
};

/** Every match in the writing, in document order. */
export const findNoteMatches = (
  value: WritingValue,
  query: string,
): NoteMatch[] => {
  const queryLower = query.toLowerCase();
  if (!queryLower) return [];
  return value.flatMap((block, blockIndex) =>
    blockMatchRanges(block, blockIndex, queryLower).map((range) => ({
      blockIndex,
      range,
    })),
  );
};
