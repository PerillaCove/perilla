/**
 * Where a caret-anchored popover (the connect picker, the link dialog)
 * opens. It prefers below by default and chooses the roomier side when neither
 * side can hold the expected panel, reporting the height available there. The
 * component decides which of its contents scroll inside that boundary.
 */

export type PopoverPlacement = {
  left: number;
  top?: number;
  bottom?: number;
  maxHeight?: number;
};

const GAP = 8;
const MARGIN = 12;
const POPOVER_WIDTH = 340;

export type PopoverViewport = { width: number; height: number };

export const browserViewportSize = (): PopoverViewport => ({
  width: window.visualViewport?.width ?? window.innerWidth,
  height: window.visualViewport?.height ?? window.innerHeight,
});

export const observePopoverViewport = (onChange: () => void) => {
  const visualViewport = window.visualViewport;
  window.addEventListener("scroll", onChange, true);
  window.addEventListener("resize", onChange);
  visualViewport?.addEventListener("resize", onChange);
  visualViewport?.addEventListener("scroll", onChange);
  return () => {
    window.removeEventListener("scroll", onChange, true);
    window.removeEventListener("resize", onChange);
    visualViewport?.removeEventListener("resize", onChange);
    visualViewport?.removeEventListener("scroll", onChange);
  };
};

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.max(minimum, Math.min(value, maximum));

export const caretPopoverPlacement = (
  caret: Pick<DOMRect, "left" | "top" | "bottom"> | null,
  estimatedHeight: number,
  viewport: PopoverViewport,
  width = POPOVER_WIDTH,
  preferredSide: "above" | "below" = "below",
): PopoverPlacement => {
  const availableWidth = Math.max(0, viewport.width - MARGIN * 2);
  const renderedWidth = Math.min(width, availableWidth);
  const left = clamp(
    caret?.left ?? 24,
    MARGIN,
    Math.max(MARGIN, viewport.width - renderedWidth - MARGIN),
  );
  const verticalEdge = Math.max(MARGIN, viewport.height - MARGIN);
  if (!caret) {
    const top = clamp(80, MARGIN, verticalEdge);
    return {
      left,
      maxHeight: Math.max(0, viewport.height - top - MARGIN),
      top,
    };
  }

  const below = clamp(caret.bottom + GAP, MARGIN, verticalEdge);
  const aboveBottom = clamp(
    viewport.height - caret.top + GAP,
    MARGIN,
    verticalEdge,
  );
  const belowHeight = Math.max(0, viewport.height - below - MARGIN);
  const aboveHeight = Math.max(0, viewport.height - aboveBottom - MARGIN);
  const openAbove =
    preferredSide === "above"
      ? aboveHeight >= estimatedHeight || aboveHeight >= belowHeight
      : belowHeight < estimatedHeight && aboveHeight > belowHeight;
  if (openAbove) {
    return { left, bottom: aboveBottom, maxHeight: aboveHeight };
  }
  return { left, maxHeight: belowHeight, top: below };
};

/** The editor owns the hover's coordinates, including when its host scrolls. */
export const connectionHoverPlacement = (
  anchor: HTMLElement,
  surface: HTMLElement,
): PopoverPlacement => {
  const bounds = surface.getBoundingClientRect();
  const rect = anchor.getBoundingClientRect();
  return caretPopoverPlacement(
    {
      left: rect.left - bounds.left - surface.clientLeft,
      top: rect.top - bounds.top - surface.clientTop,
      bottom: rect.bottom - bounds.top - surface.clientTop,
    },
    40,
    { width: surface.clientWidth, height: surface.clientHeight },
  );
};
