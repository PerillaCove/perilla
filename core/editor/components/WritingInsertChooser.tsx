import { useState } from "react";
import { LABELS, USER_NOUN } from "@perilla/host/user-facing-labels";
import { InsertionChooser, InsertionChoice } from "./InsertionChooser";

const choices = [
  ["math", LABELS.insertMath, "Write a LaTeX equation", "∑"],
  ["table", LABELS.insertTable, "Add an editable grid", "▦"],
  ["diagram", LABELS.insertDiagram, "Draw with Mermaid", "⇢"],
  [
    "excerpt",
    "Excerpt",
    `Include a section from another ${USER_NOUN.singular}`,
    "“ ”",
  ],
  [
    "markdown",
    LABELS.pasteMarkdown,
    "Turn Markdown into editable writing",
    "M↓",
  ],
] as const;
export type WritingInsertKind = (typeof choices)[number][0];

export function WritingInsertChooser({
  onChoose,
  onClose,
}: {
  onChoose: (kind: WritingInsertKind, source?: string) => void;
  onClose: () => void;
}) {
  const [markdown, setMarkdown] = useState<string | null>(null);
  return (
    <InsertionChooser
      title={markdown === null ? LABELS.insert : LABELS.pasteMarkdown}
      closeLabel="Close Insert chooser"
      onClose={onClose}
      onBack={markdown === null ? undefined : () => setMarkdown(null)}
    >
      {markdown !== null ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (markdown.trim()) onChoose("markdown", markdown);
          }}
        >
          <textarea
            autoFocus
            aria-label="Markdown source"
            className="writing-source-field"
            placeholder="Paste Markdown here"
            rows={6}
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
          />
          <div className="writing-structure-actions">
            <button disabled={!markdown.trim()} type="submit">
              Insert into writing
            </button>
          </div>
        </form>
      ) : (
        choices.map(([kind, label, description, symbol], i) => (
          <InsertionChoice
            key={kind}
            autoFocus={!i}
            label={label}
            description={description}
            preview={
              <span
                aria-hidden="true"
                className="flex h-10 w-12 shrink-0 items-center justify-center rounded-[7px] bg-nl-bg text-nl-accent"
              >
                {symbol}
              </span>
            }
            onClick={() =>
              kind === "markdown" ? setMarkdown("") : onChoose(kind)
            }
          />
        ))
      )}
    </InsertionChooser>
  );
}
