/**
 * A title/heading marker's popover, as state: which place is open and where,
 * a fixed placement that follows the anchor through scroll and resize,
 * light dismissal, and the rows the shared component lists. One hook,
 * because the editor and the reader owned identical machinery around one
 * component — only what selecting a row DOES differs, and that stays with
 * each surface.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  browserViewportSize,
  caretPopoverPlacement,
  observePopoverViewport,
  type PopoverPlacement,
} from "./popover-placement";
import { useDismissOnOutside } from "./use-dismiss-on-outside";
import { connectionRowsAt, type ConnectionRow } from "./extract-connections";
import type { WritingConnection } from "./writing-types";

const WIDTH = 304;
const VIEWPORT_MARGIN = 12;

export const connectionsPopoverPlacement = (
  caret: Pick<DOMRect, "left" | "top" | "bottom"> | null,
  viewport: { width: number; height: number },
): PopoverPlacement => {
  const placement = caretPopoverPlacement(
    caret,
    viewport.height / 2,
    viewport,
    WIDTH,
  );
  const availableHeight =
    placement.top === undefined
      ? viewport.height - (placement.bottom ?? 0) - VIEWPORT_MARGIN
      : viewport.height - placement.top - VIEWPORT_MARGIN;

  return {
    ...placement,
    maxHeight: Math.min(viewport.height / 2, availableHeight),
  };
};

export const useConnectionsPopover = (
  /** The set the surface's marker counts derive from, so number and rows
   *  can never disagree — the editor's whole neighborhood, a public
   *  page's outgoing connections. */
  connections: WritingConnection[],
  onDismiss?: () => void,
): {
  /** The marker was pressed: open its list there, or close it — the
   *  outside-dismiss spares the trigger (use-dismiss-on-outside), so the
   *  click arrives here to toggle rather than reopen. Stable, so the
   *  editor hands it through its memoized context without changing that
   *  memo's cadence. */
  open(blockId: string | null, anchor: HTMLElement): void;
  close(): void;
  blockId: string | null;
  rows: ConnectionRow[];
  /** Null while closed — the render gate. */
  placement: PopoverPlacement | null;
  panelRef: React.MutableRefObject<HTMLDivElement | null>;
} => {
  const [anchor, setAnchor] = useState<{
    blockId: string | null;
    element: HTMLElement;
  } | null>(null);
  const [placement, setPlacement] = useState<PopoverPlacement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  // The dismissal regions are refs; the anchor arrives as state, so a ref
  // mirrors it.
  const anchorRef = useRef<HTMLElement | null>(null);
  anchorRef.current = anchor?.element ?? null;

  const open = useCallback((blockId: string | null, element: HTMLElement) => {
    setAnchor((current) =>
      current?.blockId === blockId ? null : { blockId, element },
    );
  }, []);
  const close = useCallback(() => setAnchor(null), []);

  useEffect(() => {
    if (!anchor) {
      setPlacement(null);
      return;
    }
    const place = () =>
      setPlacement(
        connectionsPopoverPlacement(
          anchor.element.getBoundingClientRect(),
          browserViewportSize(),
        ),
      );
    place();
    return observePopoverViewport(place);
  }, [anchor]);

  useDismissOnOutside(
    anchor !== null,
    () => {
      onDismiss?.();
      close();
    },
    [panelRef, anchorRef],
  );

  // Recomputed while open, so the list stays live as connections change.
  const rows = useMemo(
    () => (anchor ? connectionRowsAt(anchor.blockId, connections) : []),
    [anchor, connections],
  );

  return {
    open,
    close,
    rows,
    placement,
    panelRef,
    blockId: anchor?.blockId ?? null,
  };
};
