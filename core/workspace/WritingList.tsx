import { SidebarShell } from "../SidebarShell";
import {
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { WritingRows } from "./WritingRows";
import type { WritingTheme } from "@writing-system/host/writing-theme";
import {
  Highlighted,
  SidebarChrome,
  SidebarSearch,
  WritingItemText,
  writingItemClass,
} from "../sidebar-chrome";
import {
  buildSnippet,
  clipLine,
  displayTerms,
  highlightMatches,
  parseSearchTerms,
  searchWritings,
  type WritingSearchEntry,
} from "../editor/writing-search";
import { LABELS } from "@writing-system/host/user-facing-labels";

/** Search and selection work independently of the host's account controls. */
export const WritingList = ({
  entries,
  selectedWritingId,
  onSelect,
  onPrefetch,
  onCreate,
  theme,
  onToggleTheme,
  hideCreate = false,
  footer,
  onSearchFocus,
  searchStatus = "ready",
}: {
  entries: WritingSearchEntry[];
  selectedWritingId: string | null;
  onSelect(id: string): void;
  onPrefetch?(id: string): void;
  onCreate(): void;
  theme: WritingTheme;
  onToggleTheme?(): void;
  hideCreate?: boolean;
  footer?: ReactNode;
  onSearchFocus?(): void;
  searchStatus?: "idle" | "loading" | "ready" | "error";
}) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const canSearch = entries.length >= 2;
  useEffect(() => {
    if (!canSearch) {
      setQuery("");
      setActiveIndex(0);
    }
  }, [canSearch]);
  const terms = useMemo(() => parseSearchTerms(query), [query]);
  const highlightTerms = useMemo(() => displayTerms(query), [query]);
  const searchIncomplete = terms.length > 0 && searchStatus !== "ready";
  // Filtered and ranked in one move: the strongest evidence stands first
  // (writing-search.ts), and within a tier recency holds as ever.
  const visible = useMemo(
    () => searchWritings(entries, query),
    [entries, query],
  );

  const onSearchChange = (value: string) => {
    onSearchFocus?.();
    setQuery(value);
    setActiveIndex(0);
  };

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (searchIncomplete) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, visible.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const entry = visible[activeIndex];
      if (entry) onSelect(entry.id);
    }
  };

  return (
    <SidebarShell
      header={<SidebarChrome onToggleTheme={onToggleTheme} theme={theme} />}
      footer={footer}
    >
      {!hideCreate ? (
        <div className="px-4 pb-2.5">
          <button
            className="nl-primary-cta flex w-full items-center justify-center gap-[7px] rounded-[9px] px-3 py-[9px] text-[13.5px] font-semibold transition focus:outline-none focus:ring-2 focus:ring-nl-accent active:translate-y-px"
            onClick={onCreate}
          >
            <span className="-mt-px text-base leading-none">+</span>{" "}
            {LABELS.create}
          </button>
        </div>
      ) : null}

      {canSearch ? (
        <SidebarSearch
          onFocus={onSearchFocus}
          onChange={onSearchChange}
          onKeyDown={onSearchKeyDown}
          value={query}
        />
      ) : null}

      {/* No section label above the list — the list speaks for itself; only
          a search in progress earns a line, for its match count. */}
      {terms.length > 0 && !searchIncomplete ? (
        <div className="flex items-baseline justify-end px-5 pb-2 pt-1">
          <span className="text-[11px] text-nl-ink-3">
            {visible.length} of {entries.length}
          </span>
        </div>
      ) : null}

      <WritingRows
        entries={searchIncomplete ? [] : visible}
        activeIndex={terms.length > 0 ? activeIndex : undefined}
        empty={
          searchIncomplete ? (
            <p
              className="px-3 py-4 text-[13px] text-nl-ink-3"
              role={searchStatus === "error" ? "alert" : "status"}
            >
              {searchStatus === "error" ? (
                <>
                  {LABELS.searchFailed}{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={onSearchFocus}
                  >
                    {LABELS.retry}
                  </button>
                </>
              ) : (
                LABELS.searchLoading
              )}
            </p>
          ) : terms.length > 0 ? (
            <p className="px-3 py-4 text-[13px] text-nl-ink-3">
              No matches for “{query.trim()}”.
            </p>
          ) : null
        }
      >
        {(entry, index, attributes) => {
          const selected = entry.id === selectedWritingId;
          const keyboardActive = terms.length > 0 && index === activeIndex;
          // Bound the actual DOM text so browser find cannot search unopened bodies.
          const preview = buildSnippet(entry.text, highlightTerms);
          return (
            <button
              {...attributes}
              key={entry.id}
              className={writingItemClass(
                keyboardActive ? "highlighted" : selected ? "selected" : "idle",
              )}
              onClick={() => onSelect(entry.id)}
              onPointerEnter={(event) => {
                if (!selected && event.pointerType !== "touch")
                  onPrefetch?.(entry.id);
              }}
              onFocus={() => {
                if (!selected) onPrefetch?.(entry.id);
              }}
              data-writing-id={entry.id}
            >
              <WritingItemText
                selected={selected}
                subtitle={
                  preview ? (
                    <Highlighted
                      segments={highlightMatches(preview, highlightTerms)}
                    />
                  ) : (
                    "Empty"
                  )
                }
                title={
                  <Highlighted
                    segments={highlightMatches(
                      clipLine(entry.title),
                      highlightTerms,
                    )}
                  />
                }
              />
            </button>
          );
        }}
      </WritingRows>
    </SidebarShell>
  );
};
