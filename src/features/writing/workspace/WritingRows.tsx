import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  defaultRangeExtractor,
  useVirtualizer,
  type Range,
} from "@tanstack/react-virtual";

type RowAttributes = {
  "data-index": number;
  "data-writing-row": string;
  ref?: (element: HTMLElement | null) => void;
  style?: CSSProperties;
};

/** Each mounted list owns its scroll viewport and measured rows. */
export function WritingRows<T extends { id: string }>({
  entries,
  activeIndex,
  children,
  empty,
  as: Container = "div",
}: {
  entries: T[];
  activeIndex?: number;
  children(entry: T, index: number, attributes: RowAttributes): ReactNode;
  empty?: ReactNode;
  as?: "div" | "nav";
}) {
  const listRef = useRef<HTMLElement | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const moveFocus = useRef(false);
  const focusedIndex = entries.findIndex((entry) => entry.id === focusedKey);
  const virtualized = entries.length > 50;
  const rangeExtractor = useCallback(
    (range: Range) => {
      const indices = defaultRangeExtractor(range);
      // Keep keyboard focus mounted even when the pointer scrolls elsewhere.
      for (const index of [focusedIndex, activeIndex ?? -1]) {
        if (index >= 0 && index < range.count && !indices.includes(index))
          indices.push(index);
      }
      return indices.sort((a, b) => a - b);
    },
    [focusedIndex, activeIndex],
  );
  const rows = useVirtualizer({
    count: entries.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => 64,
    getItemKey: (index) => entries[index].id,
    overscan: 6,
    enabled: virtualized,
    rangeExtractor,
  });
  useEffect(() => {
    if (activeIndex !== undefined && entries[activeIndex] && virtualized)
      rows.scrollToIndex(activeIndex, { align: "auto" });
  }, [activeIndex, entries, rows, virtualized]);
  useLayoutEffect(() => {
    if (!moveFocus.current || focusedIndex < 0) return;
    moveFocus.current = false;
    if (virtualized) rows.scrollToIndex(focusedIndex, { align: "auto" });
    const element = listRef.current?.querySelector<HTMLElement>(
      `[data-index="${focusedIndex}"]`,
    );
    element?.focus({ preventScroll: virtualized });
  }, [focusedIndex, rows, virtualized]);

  return (
    <Container
      ref={(element) => {
        listRef.current = element;
      }}
      className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-2"
      onFocus={(event) => {
        const row = event.target.closest<HTMLElement>("[data-writing-row]");
        if (row) setFocusedKey(row.dataset.writingRow!);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setFocusedKey(null);
      }}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const row = (event.target as HTMLElement).closest<HTMLElement>(
          "[data-writing-row]",
        );
        if (!row) return;
        const index = Number(row.dataset.index);
        const next =
          event.key === "End"
            ? entries.length - 1
            : event.key === "Home"
              ? 0
              : event.key === "ArrowDown" ||
                  (event.key === "Tab" && !event.shiftKey)
                ? index + 1
                : event.key === "ArrowUp" ||
                    (event.key === "Tab" && event.shiftKey)
                  ? index - 1
                  : -1;
        if (!entries[next] || next === index) return;
        event.preventDefault();
        moveFocus.current = true;
        setFocusedKey(entries[next].id);
      }}
    >
      {entries.length === 0 ? (
        empty
      ) : (
        <div
          className={virtualized ? "relative" : "space-y-0.5"}
          style={virtualized ? { height: rows.getTotalSize() } : undefined}
        >
          {(virtualized
            ? rows.getVirtualItems()
            : entries.map((_, index) => ({ index, start: 0 }))
          ).map((row) =>
            children(entries[row.index], row.index, {
              "data-index": row.index,
              "data-writing-row": entries[row.index].id,
              ref: virtualized ? rows.measureElement : undefined,
              style: virtualized
                ? {
                    position: "absolute",
                    top: 0,
                    left: 0,
                    transform: `translateY(${row.start}px)`,
                  }
                : undefined,
            }),
          )}
        </div>
      )}
    </Container>
  );
}
