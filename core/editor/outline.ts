import type { HeadingLevel } from "./writing-types";

/** A heading as measured in the scroll container's coordinate space. */
export type MeasuredHeading = {
  blockId: string;
  top: number;
  height: number;
};

/**
 * The heading the viewport is "in": the last heading, in document order,
 * whose top sits at or above the threshold. Zero-height headings are
 * invisible — folded away, or inside a chunk the browser skipped — and a
 * highlight for something invisible would lie, so they never qualify.
 * Null when nothing qualifies: the writer is up above the first heading.
 */
export const activeOutlineBlockId = (
  measured: readonly MeasuredHeading[],
  threshold: number,
): string | null => {
  let active: string | null = null;
  for (const heading of measured) {
    if (heading.top > threshold) break;
    if (heading.height > 0) active = heading.blockId;
  }
  return active;
};

/**
 * How deep an outline row indents. The body's floor is h2 (the title is
 * the h1), and the body is flat — depth is level arithmetic, never
 * nesting, so an h4 straight under an h2 still sits two steps in.
 * Clamped at zero for any legacy h1 that predates the demotion rule.
 */
export const outlineDepth = (level: HeadingLevel): number =>
  Math.max(0, level - 2);
