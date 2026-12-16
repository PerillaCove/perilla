/**
 * The sidebar chrome shared by every writing surface — the editor's sidebar
 * (src/components/Writings/WritingsSidebar.tsx) and the public reader's
 * (src/reader/ReaderApp.tsx). One source for the brand row, the section
 * label, and the writing-list item recipe, so the two panels cannot drift:
 * a change here is the change on both surfaces.
 *
 * Shared with the reader — keep this file listed in
 * tailwind.reader.config.js `content`, or its utilities are pruned from the
 * reader stylesheet.
 */

import type { KeyboardEvent, ReactNode, MouseEventHandler } from "react";
import type { WritingTheme } from "@writing-system/host/writing-theme";
import type { HighlightSegment } from "./editor/writing-search";
import { ThemeToggle } from "./ThemeToggle";
import { BrandMark } from "@writing-system/host/BrandMark";
import { LABELS } from "@writing-system/host/user-facing-labels";

/**
 * The brand row, with an optional theme control when the host owns that action.
 * The editor renders the wordmark as its <h1>; the reader renders
 * it as a link back to the site.
 */
export const SidebarChrome = ({
  theme,
  onToggleTheme,
  brandHref,
  onBrandClick,
}: {
  theme: WritingTheme;
  onToggleTheme?: () => void;
  /** Link target for the mark; omitted, the wordmark is the surface's h1. */
  brandHref?: string;
  onBrandClick?: MouseEventHandler<HTMLAnchorElement>;
}) => (
  <div className="flex items-center justify-between py-3.5 pl-5 pr-4 lg:pt-[18px]">
    {brandHref ? (
      <BrandMark href={brandHref} onClick={onBrandClick} />
    ) : (
      <BrandMark heading />
    )}
    {onToggleTheme ? (
      <ThemeToggle onToggle={onToggleTheme} theme={theme} />
    ) : null}
  </div>
);

/**
 * The search field above a writing list. Escape belongs to the field itself —
 * clear, then release focus — so both sidebars answer it the same way; a
 * surface with further key handling (the editor's arrow navigation) passes
 * `onKeyDown` for everything else.
 */
export const SidebarSearch = ({
  value,
  onChange,
  onKeyDown,
  onFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  /** Reaching for search — the reader loads its corpus here. */
  onFocus?: () => void;
}) => (
  <div className="px-4 pb-2">
    <div className="relative">
      <input
        data-writing-search=""
        aria-label={LABELS.search}
        className="w-full rounded-[9px] border border-nl-line bg-nl-panel py-[7px] pl-3 pr-8 text-[13px] text-nl-ink outline-none transition placeholder:text-nl-ink-3 focus:border-nl-accent focus:ring-2 focus:ring-nl-accent"
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            if (value) onChange("");
            else event.currentTarget.blur();
            return;
          }
          onKeyDown?.(event);
        }}
        placeholder={LABELS.search}
        type="text"
        value={value}
      />
      {value ? (
        <button
          aria-label="Clear search"
          className="absolute right-1 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[7px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink"
          onClick={() => onChange("")}
          type="button"
        >
          ✕
        </button>
      ) : null}
    </div>
  </div>
);

/** A search hit's text, with the matched runs marked. */
export const Highlighted = ({ segments }: { segments: HighlightSegment[] }) => (
  <>
    {segments.map((segment, index) =>
      segment.match ? (
        <mark
          className="rounded-[3px] bg-nl-accent-soft text-nl-accent-ink"
          key={index}
        >
          {segment.text}
        </mark>
      ) : (
        <span key={index}>{segment.text}</span>
      ),
    )}
  </>
);

/** The small uppercase section label ("Connections"). */
export const SIDEBAR_LABEL_CLASS =
  "text-[11px] font-semibold uppercase tracking-[0.08em] text-nl-ink-3";

export type WritingItemState = "idle" | "selected" | "highlighted";

/**
 * Container recipe for one entry in a writing list. Works on a <button>
 * (editor) or an <a> (reader) alike.
 */
export const writingItemClass = (state: WritingItemState) =>
  `flex w-full flex-col gap-[3px] rounded-[9px] px-3 py-2.5 text-left text-nl-ink no-underline transition ${
    state === "highlighted"
      ? "bg-nl-accent-soft"
      : state === "selected"
        ? "bg-nl-hover"
        : "hover:bg-nl-hover"
  }`;

/** Title-and-subtitle body of a writing-list entry. */
export const WritingItemText = ({
  selected,
  title,
  subtitle,
}: {
  selected: boolean;
  title: ReactNode;
  subtitle: ReactNode;
}) => (
  <>
    <span
      className={`block w-full truncate text-[13.5px] ${
        selected ? "font-semibold" : "font-medium"
      }`}
    >
      {title}
    </span>
    <span className="block w-full truncate text-xs text-nl-ink-3">
      {subtitle}
    </span>
  </>
);
