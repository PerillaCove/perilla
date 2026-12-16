/**
 * The outline — a floating map of the writing's headings, summoned from the
 * header. A row per heading, indented by level the way the sections nest;
 * the row whose section the viewport is in carries the highlight. Clicking
 * a row travels there. The search uses the shared heading filter, but nothing here takes
 * focus uninvited: the panel is a map first, and the keyboard stays in the
 * writing until the writer reaches for the field.
 */

import "./outline-panel.css";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { HeadingIndexEntry } from "../writing-types";
import { outlineDepth } from "../outline";
import { filterHeadingGroups } from "../heading-filter";
import { LABELS } from "@writing-system/host/user-facing-labels";
import { SIDEBAR_LABEL_CLASS } from "../../sidebar-chrome";

/**
 * Roughly what the list shows before it scrolls. Search earns its place
 * exactly when scanning stops being complete; under that, a field would be
 * chrome for a list the eye already holds whole.
 */
const SEARCHABLE_FROM = 12;

export const OutlinePanel = memo(
  ({
    headings,
    root,
    activeBlockId,
    onSelect,
    onClose,
    presentation = "popover",
    readOnly = false,
  }: {
    root?: { title: string; onSelect(): void };
    /** A title-only outline is available when a root is supplied. */
    headings: HeadingIndexEntry[];
    /** The heading whose section holds the viewport, if any is visible. */
    activeBlockId: string | null;
    onSelect(blockId: string): void;
    onClose?(): void;
    presentation?: "popover" | "sidebar";
    readOnly?: boolean;
  }) => {
    const listRef = useRef<HTMLDivElement | null>(null);
    const [query, setQuery] = useState("");

    // A query outlives its field only as dead state: when the outline
    // shrinks under the threshold the input goes, and the standing query
    // must stop filtering a list that no longer shows it.
    const searchable = headings.length > SEARCHABLE_FROM;
    const filtered = useMemo(
      () =>
        filterHeadingGroups(
          [{ noteId: headings[0]?.noteId ?? "", noteTitle: null, headings }],
          searchable ? query : "",
        )[0]?.headings ?? [],
      [headings, query, searchable],
    );

    const selectHeading = (blockId: string) => {
      if (readOnly) return;
      onSelect(blockId);
      onClose?.();
    };

    // A long outline follows the reading position the way the reading
    // position follows a click: the highlighted row stays in view. Move
    // only this list — scrollIntoView can also move the writing's scroll
    // ancestor, dragging a reader back to the top of the page.
    useEffect(() => {
      if (!activeBlockId) return;
      const list = listRef.current;
      const row = list?.querySelector<HTMLElement>('[data-active="true"]');
      if (!list || !row) return;
      const listRect = list.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      if (rowRect.top < listRect.top) {
        list.scrollTop -= listRect.top - rowRect.top;
      } else if (rowRect.bottom > listRect.bottom) {
        list.scrollTop += rowRect.bottom - listRect.bottom;
      }
    }, [activeBlockId]);

    const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter" && filtered[0]) {
        event.preventDefault();
        selectHeading(filtered[0].blockId);
      }
      if (event.key === "Escape" && query) {
        // A first Escape empties the search; only an Escape with nothing
        // left to clear falls through to the panel's own closing.
        event.preventDefault();
        event.stopPropagation();
        setQuery("");
      }
    };

    return (
      <nav
        aria-label={LABELS.outline}
        className={
          presentation === "sidebar"
            ? "reader-structure flex min-h-0 flex-1 flex-col px-3 pb-4 pt-7 font-writing-ui leading-normal text-nl-ink"
            : "w-[280px] max-w-[calc(100vw-24px)] rounded-[10px] border border-nl-line bg-nl-panel p-2 font-writing-ui leading-normal text-nl-ink shadow-nl-float"
        }
      >
        <div className="mb-1 flex items-start justify-between">
          {root ? (
            <button
              className={`writing-outline-row min-w-0 flex-1 ${SIDEBAR_LABEL_CLASS}`}
              data-active={activeBlockId === null || undefined}
              aria-current={activeBlockId === null ? "location" : undefined}
              onClick={() => {
                root.onSelect();
                onClose?.();
              }}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              {root.title}
            </button>
          ) : (
            <p className={`m-0 pl-2 ${SIDEBAR_LABEL_CLASS}`}>
              {LABELS.outline}
            </p>
          )}
          {onClose ? (
            <button
              className="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-[11px] text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink"
              aria-label={`Close ${LABELS.outline.toLowerCase()}`}
              onClick={onClose}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              <span aria-hidden="true" className="fa-solid fa-xmark" />
            </button>
          ) : null}
        </div>
        {searchable ? (
          <input
            className="mb-1.5 w-full rounded-[7px] border border-nl-line bg-nl-bg px-2.5 py-1.5 text-[13px] text-nl-ink outline-none placeholder:text-nl-ink-3 focus:border-nl-accent focus:ring-2 focus:ring-nl-accent"
            aria-label={LABELS.search}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder={LABELS.search}
            value={query}
          />
        ) : null}
        {readOnly ? (
          <p className="px-2 py-2 text-xs text-nl-ink-3">Inside this island</p>
        ) : null}
        <div
          className={
            presentation === "sidebar"
              ? "min-h-0 overflow-y-auto motion-safe:scroll-smooth"
              : "max-h-[min(60dvh,420px)] overflow-y-auto motion-safe:scroll-smooth"
          }
          ref={listRef}
        >
          {filtered.length === 0 && (!root || query.trim()) ? (
            <p className="m-0 px-2 pb-2 pt-1 text-[13px] text-nl-ink-3">
              {LABELS.noHeadings}
            </p>
          ) : (
            filtered.map((heading) => {
              const depth = outlineDepth(heading.level);
              const isActive = heading.blockId === activeBlockId;
              return (
                <button
                  className={`writing-outline-row ${
                    depth === 0
                      ? "text-[13px] text-nl-ink"
                      : "text-[12.5px] text-nl-ink-2"
                  }`}
                  data-active={isActive || undefined}
                  aria-current={isActive ? "location" : undefined}
                  disabled={readOnly}
                  key={heading.blockId}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectHeading(heading.blockId)}
                  style={{ paddingLeft: `${0.625 + depth * 0.75}rem` }}
                  title={heading.text}
                  type="button"
                >
                  {heading.text}
                </button>
              );
            })
          )}
        </div>
      </nav>
    );
  },
);
