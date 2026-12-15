/**
 * A heading's section — the run of blocks under it — and what collapsing one
 * hides.
 *
 * The body is a flat list: a heading and its content are siblings, not parent
 * and child. A section is therefore
 * not a node but a *range*, read off the document: everything after a heading
 * until the next heading of the same or shallower level, so collapsing an h2
 * takes the h3s under it along.
 *
 * Every function here derives from the live document, which is what makes
 * collapsing self-healing: delete a collapsed heading and its content comes
 * back, because the range that hid it no longer exists. Nothing can be
 * orphaned into invisibility.
 */

import type { WritingValue } from "./writing-types";
import { isHeadingType } from "./writing-document";
import { getHeadingLevel } from "./heading-index";

type Block = WritingValue[number];

const blockIdOf = (node: Block) =>
  typeof node.blockId === "string" ? node.blockId : "";

const headingLevelOf = (node: Block) =>
  isHeadingType(node.type) ? getHeadingLevel(node.type) : null;

/**
 * Where a heading's section ends, exclusive. A block that is not a heading
 * owns nothing, so its section is empty.
 */
export const sectionEnd = (value: WritingValue, index: number) => {
  const level = value[index] ? headingLevelOf(value[index]) : null;
  if (level === null) return index + 1;
  let end = index + 1;
  while (end < value.length) {
    const next = headingLevelOf(value[end]);
    if (next !== null && next <= level) break;
    end += 1;
  }
  return end;
};

/**
 * Whether a heading has anything under it — a chevron would otherwise lie.
 * The block right after it settles the question, which matters: every
 * heading asks this on every change to the writing.
 */
export const hasSectionContent = (value: WritingValue, index: number) => {
  const level = value[index] ? headingLevelOf(value[index]) : null;
  const next = value[index + 1];
  if (level === null || !next) return false;
  const nextLevel = headingLevelOf(next);
  return nextLevel === null || nextLevel > level;
};

/**
 * The blocks a collapsed heading hides, as top-level indexes. One pass: a
 * collapsed heading opens a hiding level, and the next heading at that level
 * or shallower closes it. A collapsed heading inside an already hidden range
 * needs no accounting — it is hidden along with everything else.
 */
export const hiddenBlockIndexes = (
  value: WritingValue,
  collapsedIds: ReadonlySet<string>,
) => {
  const hidden = new Set<number>();
  if (collapsedIds.size === 0) return hidden;

  let hidingLevel: number | null = null;
  value.forEach((node, index) => {
    const level = headingLevelOf(node);
    if (level !== null && hidingLevel !== null && level <= hidingLevel) {
      hidingLevel = null;
    }
    if (hidingLevel !== null) {
      hidden.add(index);
      return;
    }
    if (level !== null && collapsedIds.has(blockIdOf(node)))
      hidingLevel = level;
  });
  return hidden;
};

/**
 * Every collapsed heading whose section covers a block, innermost first.
 * Travelling to a block means expanding all of them — a heading nested in a
 * collapsed section is itself hidden, so revealing one is never enough.
 */
export const headingsHiding = (
  value: WritingValue,
  collapsedIds: ReadonlySet<string>,
  index: number,
): string[] => {
  if (collapsedIds.size === 0) return [];

  const open: { blockId: string; level: number }[] = [];
  const close = (level: number) => {
    while (open.length > 0 && open[open.length - 1].level >= level) open.pop();
  };
  for (let i = 0; i < index; i += 1) {
    const level = headingLevelOf(value[i]);
    if (level === null) continue;
    // Any heading closes the collapsed sections it is not inside — whether
    // it is collapsed itself or not.
    close(level);
    const blockId = blockIdOf(value[i]);
    if (blockId && collapsedIds.has(blockId)) open.push({ blockId, level });
  }
  // The block itself closes sections too, when it is a heading: the heading
  // that ends a collapsed section is visible, and only sections shallower
  // than it can hide it.
  const ownLevel = value[index] ? headingLevelOf(value[index]) : null;
  if (ownLevel !== null) close(ownLevel);
  return open.reverse().map((entry) => entry.blockId);
};
