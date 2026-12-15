/** One arrangement shared by a surface's panel and expanded graph. */
import { useRef, useState } from "react";
import type { GraphNodeOverrides } from "./connection-graph-presentation";
import { useStableHandler } from "./use-stable-handler";

export const EMPTY_OVERRIDES: GraphNodeOverrides = {};

/** Public data may be older or malformed; keep only usable positions. */
export const parseGraphLayout = (raw: unknown): GraphNodeOverrides => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return EMPTY_OVERRIDES;
  const layout = new Map<string, { x: number; y: number }>();
  for (const [id, point] of Object.entries(raw)) {
    if (!point || typeof point !== "object") continue;
    const { x, y } = point as { x?: unknown; y?: unknown };
    if (typeof x !== "number" || !Number.isFinite(x)) continue;
    if (typeof y !== "number" || !Number.isFinite(y)) continue;
    layout.set(id, { x, y });
  }
  return layout.size > 0 ? Object.fromEntries(layout) : EMPTY_OVERRIDES;
};

/**
 * Only ids that still name a presented entity are kept: a dragged heading or
 * compound writing that disappears positions nothing either way, and there
 * is no reason to remember it forever. Identity is preserved when nothing is
 * stale.
 */
export const pruneGraphLayout = (
  overrides: GraphNodeOverrides,
  liveIds: ReadonlySet<string>,
): GraphNodeOverrides => {
  const live = Object.entries(overrides).filter(([id]) => liveIds.has(id));
  if (live.length === Object.keys(overrides).length) return overrides;
  return live.length > 0 ? Object.fromEntries(live) : EMPTY_OVERRIDES;
};

/** Hosts supply persistence explicitly; reader changes live only in this mount. */
export const useGraphLayout = (
  writingId: string,
  initial: GraphNodeOverrides = EMPTY_OVERRIDES,
  onChange?: (next: GraphNodeOverrides) => void,
  resetTo: GraphNodeOverrides = initial,
) => {
  const arrangements = useRef(new Map<string, GraphNodeOverrides>());
  const [, render] = useState(0);
  const [resetVersion, setResetVersion] = useState(0);
  const overrides = arrangements.current.get(writingId) ?? initial;
  const apply = useStableHandler((next: GraphNodeOverrides) => {
    const current = arrangements.current.get(writingId) ?? initial;
    arrangements.current.set(writingId, next);
    render((revision) => revision + 1);
    if (JSON.stringify(current) !== JSON.stringify(next)) onChange?.(next);
  });
  const reset = useStableHandler(() => {
    apply(resetTo);
    setResetVersion((revision) => revision + 1);
  });
  const snapshot = useStableHandler(
    () => arrangements.current.get(writingId) ?? initial,
  );
  const discard = useStableHandler(() => {
    arrangements.current.clear();
    render((revision) => revision + 1);
  });
  return { overrides, apply, reset, resetVersion, snapshot, discard };
};
