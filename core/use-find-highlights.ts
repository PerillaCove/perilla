import { useEffect } from "react";

// Shared names and styles in writing.css. Each mounted surface contributes
// only its own ranges, so closing one find bar cannot erase another's paint.
const MATCH_HIGHLIGHT = "pc-find-match";
const ACTIVE_HIGHLIGHT = "pc-find-active";

const paintRanges = (
  name: string,
  ranges: readonly (Range | null)[],
  priority = 0,
) => {
  if (
    typeof CSS === "undefined" ||
    !("highlights" in CSS) ||
    typeof Highlight === "undefined"
  )
    return;
  const registry = CSS.highlights;
  const highlight = registry.get(name) ?? new Highlight();
  highlight.priority = priority;
  for (const range of ranges) {
    if (range) highlight.add(range);
  }
  if (highlight.size > 0) registry.set(name, highlight);
  return () => {
    for (const range of ranges) {
      if (range) highlight.delete(range);
    }
    if (highlight.size === 0 && registry.get(name) === highlight)
      registry.delete(name);
  };
};

/** Paint is independent of Slate leaves and React's DOM. Stepping changes
 * only the active range; unsupported browsers still count and navigate. */
export const useFindHighlights = (
  ranges: readonly (Range | null)[],
  activeRange: Range | null,
) => {
  useEffect(() => paintRanges(MATCH_HIGHLIGHT, ranges), [ranges]);
  useEffect(
    () => paintRanges(ACTIVE_HIGHLIGHT, activeRange ? [activeRange] : [], 1),
    [activeRange],
  );
};
