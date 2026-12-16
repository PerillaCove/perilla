/**
 * The find bar ⌘F summons — the writing's own, standing where the browser's
 * would (top right), because the browser's reads the whole page when the
 * question is about this note. Two surfaces share it — the editor
 * (find-in-note.ts) and a published page (reader-find.ts) — so each wraps
 * it in its own positioning; the bar is only the panel.
 *
 * Same keys as the native bar: Enter and Shift+Enter step through matches,
 * Escape hands focus back to the writing. The count is the bar's whole
 * report — every match it announces is highlighted in the text, none are
 * hidden somewhere the eye cannot follow.
 */

import type { KeyboardEvent, RefObject } from "react";
import { LABELS } from "@writing-system/host/user-facing-labels";

const stepButtonClass =
  "flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-[11px] text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink disabled:opacity-40 disabled:hover:bg-transparent";

export const FindInNoteBar = ({
  query,
  activeIndex,
  total,
  inputRef,
  onQueryChange,
  onStep,
  onClose,
}: {
  query: string;
  /** Zero-based index of the match the bar stands on. */
  activeIndex: number;
  total: number;
  inputRef: RefObject<HTMLInputElement>;
  onQueryChange(query: string): void;
  onStep(delta: 1 | -1): void;
  onClose(): void;
}) => {
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onStep(event.shiftKey ? -1 : 1);
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div className="flex items-center gap-0.5 rounded-[10px] border border-nl-line bg-nl-panel py-1 pl-2.5 pr-1 font-writing-ui shadow-nl-float">
      <input
        ref={inputRef}
        className="w-[164px] bg-transparent text-[12.5px] text-nl-ink outline-none placeholder:text-nl-ink-3"
        aria-label={LABELS.findInNote}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={LABELS.findInNote}
        value={query}
      />
      {query ? (
        <span className="whitespace-nowrap px-1 text-[11px] tabular-nums text-nl-ink-3">
          {total === 0 ? "0/0" : `${activeIndex + 1}/${total}`}
        </span>
      ) : null}
      <button
        className={stepButtonClass}
        aria-label="Previous match"
        disabled={total === 0}
        onClick={() => onStep(-1)}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        <span aria-hidden="true" className="fa-solid fa-chevron-up" />
      </button>
      <button
        className={stepButtonClass}
        aria-label="Next match"
        disabled={total === 0}
        onClick={() => onStep(1)}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        <span aria-hidden="true" className="fa-solid fa-chevron-down" />
      </button>
      <button
        className={stepButtonClass}
        aria-label="Close find"
        onClick={onClose}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        <span aria-hidden="true" className="fa-solid fa-xmark" />
      </button>
    </div>
  );
};
