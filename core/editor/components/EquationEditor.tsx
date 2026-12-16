/**
 * The one editing surface for TeX, shared by both equation kinds: the
 * rendered mathematics stays visible above while the source is edited
 * below it, so writing LaTeX reads as shaping the equation rather than
 * filling a form. Every change lands in the node immediately — the
 * document is the state; there is no draft to lose.
 *
 * The card starts as a useful writing surface, grows with its source, and
 * keeps a vertical resize handle for deliberate extra room. Growth uses
 * `field-sizing: content` where the browser has it and line-counted `rows`
 * everywhere else; both paths stay capped so a long derivation scrolls
 * inside the card rather than swallowing the screen.
 *
 * A block equation can also carry a working — the fuller derivation kept
 * behind the equation — edited here in a second field. The card only
 * offers it where the caller can store one; the inline equation cannot.
 */

import { useEffect, useRef, useState } from "react";
import { LABELS } from "@writing-system/host/user-facing-labels";

/** Fallback height for browsers without `field-sizing: content` — the
 *  textarea gets one row per source line, with enough initial room for TeX
 *  to read as writing rather than a cramped single-line field. */
export const equationEditorRows = (
  texExpression: string,
  displayMode: boolean,
): number => {
  const lines = texExpression.split("\n").length;
  return Math.min(Math.max(lines, displayMode ? 5 : 3), 12);
};

const FIELD_CLASS =
  "max-h-[40dvh] w-full resize-y overflow-y-auto rounded-[7px] border border-nl-line bg-nl-bg px-2.5 py-1.5 font-mono text-[13px] text-nl-ink outline-none [field-sizing:content] placeholder:text-nl-ink-3 focus:border-nl-accent focus:ring-2 focus:ring-nl-accent touch:text-[16px]";

export const EquationEditor = ({
  texExpression,
  displayMode,
  expansion,
  onChange,
  onDone,
  onExpansionChange,
  onRemove,
}: {
  texExpression: string;
  displayMode: boolean;
  expansion?: string;
  onChange(texExpression: string): void;
  onDone(): void;
  /** Present only where a working can live: the block equation call site. */
  onExpansionChange?(expansion: string): void;
  onRemove(): void;
}) => {
  // The fields show their own drafts, synchronous with each keystroke; the
  // node's echo is asynchronous and must never drive them. The document still
  // receives every change through onChange/onExpansionChange.
  const [draft, setDraft] = useState(texExpression);
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // autoFocus fires before Slate registers a freshly inserted parent node.
    // Wait for the committed DOM so the editor can resolve the blur target.
    const source = sourceRef.current;
    if (!source) return;
    source.focus();
    source.setSelectionRange(source.value.length, source.value.length);
  }, []);
  const [expansionDraft, setExpansionDraft] = useState(expansion ?? "");
  // An existing working is state the card must not hide, so its field stays
  // open — even once emptied, until the card closes. Blank workings vanish
  // at save-time normalization, not here.
  const [workingOpen, setWorkingOpen] = useState(
    Boolean(expansion && expansion.trim()),
  );
  const focusWorkingOnOpen = useRef(false);
  return (
    <div
      className={`${
        displayMode
          ? "w-[min(560px,calc(100vw-24px))]"
          : "w-[min(420px,calc(100vw-24px))]"
      } rounded-[10px] border border-nl-line bg-nl-panel p-2 font-writing-ui shadow-nl-float`}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onDone();
          return;
        }
        if (
          event.key === "Enter" &&
          event.target instanceof HTMLTextAreaElement
        ) {
          // A form control inside Plate must own its line breaks instead of
          // letting Enter reach the editable. Completion stays explicit.
          event.stopPropagation();
          if (event.metaKey || event.ctrlKey) {
            event.preventDefault();
            onDone();
          }
        }
      }}
    >
      <textarea
        className={`${displayMode ? "min-h-[6.5rem]" : "min-h-[4.5rem]"} ${FIELD_CLASS}`}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(event.target.value);
        }}
        placeholder={"e^{i\\pi} + 1 = 0"}
        ref={sourceRef}
        rows={equationEditorRows(draft, displayMode)}
        value={draft}
      />
      {onExpansionChange && workingOpen ? (
        <div className="mt-1.5">
          <span className="flex items-center gap-1.5 text-[11px] text-nl-ink-3">
            <span aria-hidden="true" className="writing-derivation-mark" />
            {LABELS.workingCaption}
          </span>
          <textarea
            className={`mt-1 min-h-[4.5rem] ${FIELD_CLASS}`}
            onChange={(event) => {
              setExpansionDraft(event.target.value);
              onExpansionChange(event.target.value);
            }}
            placeholder={"\\begin{aligned} … \\end{aligned}"}
            ref={(element) => {
              if (element && focusWorkingOnOpen.current) {
                focusWorkingOnOpen.current = false;
                element.focus();
              }
            }}
            rows={equationEditorRows(expansionDraft, false)}
            value={expansionDraft}
          />
        </div>
      ) : null}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-nl-ink-3">LaTeX</span>
          {/* No confirmation: removal is one ⌘Z away. */}
          <button
            className="h-[30px] rounded-[7px] px-2 text-[12px] font-medium text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-danger"
            onClick={onRemove}
            type="button"
          >
            Remove
          </button>
          {onExpansionChange && !workingOpen ? (
            <button
              className="flex h-[30px] items-center gap-1.5 rounded-[7px] px-2 text-[12px] font-medium text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink"
              onClick={() => {
                focusWorkingOnOpen.current = true;
                setWorkingOpen(true);
              }}
              type="button"
            >
              <span aria-hidden="true" className="writing-derivation-mark" />
              {LABELS.addWorking}
            </button>
          ) : null}
        </div>
        <button
          className="h-[30px] rounded-[7px] px-2.5 text-[12.5px] font-medium text-nl-accent-ink transition hover:bg-nl-accent-soft"
          onClick={onDone}
          title="⌘⏎ / Ctrl ⏎"
          type="button"
        >
          Done
        </button>
      </div>
    </div>
  );
};
