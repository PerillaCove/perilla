import { useEffect, useState, type RefObject } from "react";
import { activeOutlineBlockId } from "./outline";
import type { HeadingIndexEntry } from "./writing-types";

/**
 * Tracks the section in the upper reading area, including headings reached
 * through navigation's scroll margin. `layoutKey` remeasures after a
 * layout-only change such as folding an editor section.
 */
export const useActiveOutline = (
  open: boolean,
  headings: HeadingIndexEntry[],
  scrollContainerRef: RefObject<HTMLElement | null>,
  layoutKey?: unknown,
): string | null => {
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setActiveBlockId(null);
      return;
    }
    const container = scrollContainerRef.current;
    if (!container) return;
    let frame = 0;
    const byId = new Map<string, HTMLElement>();
    for (const element of container.querySelectorAll<HTMLElement>(
      "[data-heading-block-id]",
    ))
      byId.set(element.dataset.headingBlockId ?? "", element);
    let positions: { blockId: string; top: number; height: number }[] = [];
    const update = () => {
      frame = 0;
      setActiveBlockId(
        activeOutlineBlockId(positions, container.scrollTop + 1),
      );
    };
    const measure = () => {
      const origin =
        container.getBoundingClientRect().top - container.scrollTop;
      positions = headings.map((heading) => {
        const element = byId.get(heading.blockId);
        const rect = element?.getBoundingClientRect();
        const margin = element
          ? parseFloat(getComputedStyle(element).scrollMarginTop) || 0
          : 0;
        return {
          blockId: heading.blockId,
          top: rect
            ? rect.top - origin - Math.max(margin, container.clientHeight / 4)
            : 0,
          height: rect?.height ?? 0,
        };
      });
      update();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    measure();
    container.addEventListener("scroll", onScroll, { passive: true });
    const resize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    resize?.observe(container);
    for (const child of container.children) resize?.observe(child);
    return () => {
      container.removeEventListener("scroll", onScroll);
      resize?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [headings, layoutKey, open, scrollContainerRef]);

  return activeBlockId;
};
