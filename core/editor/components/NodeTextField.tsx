/**
 * The one labeled text field for editing a string on a node — alt text,
 * captions, and action labels on the media cards. The field owns its draft:
 * the store's echo of a keystroke arrives asynchronously, and a rewritten
 * input drops its caret to the end. Unlike the equation card, which unmounts on Done, these
 * cards live as long as the document — so a value the field itself never
 * committed (undo, a replaced cover, normalization) is still adopted.
 */

import { useContext, useRef, useState } from "react";

import { LABELS } from "@writing-system/host/user-facing-labels";
import { MediaEditingContext } from "../media-ui";

export const NodeTextField = ({
  className,
  inline = false,
  label,
  labelHidden = false,
  placeholder,
  value,
  onCommit,
}: {
  className?: string;
  inline?: boolean;
  label: string;
  labelHidden?: boolean;
  placeholder?: string;
  value: string;
  onCommit(value: string): void;
}) => {
  const active = useContext(MediaEditingContext);
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState(value);
  // The last value seen is state, not a ref: StrictMode replays the render,
  // and a ref mutated in the first pass makes the replay skip the adoption
  // while the queued draft update is discarded with that first pass.
  const [lastIncoming, setLastIncoming] = useState(value);
  if (value !== lastIncoming) {
    setLastIncoming(value);
    // The prop moved. An echo of this field's own commit matches the draft
    // and is left alone; anything else is an external write and wins.
    if (value !== draft) setDraft(value);
  }
  if (inline && !editing) {
    if (!draft && !active && !placeholder) return null;
    return (
      <div className={`media-caption ${className ?? ""}`}>
        <button
          ref={button}
          type="button"
          aria-label={LABELS.mediaEdit(label.toLowerCase())}
          aria-description={draft || undefined}
          onClick={() => setEditing(true)}
          className="media-caption-display"
        >
          {draft || placeholder || LABELS.mediaAddCaption}
        </button>
      </div>
    );
  }
  return (
    <label
      className={`media-text-field ${inline ? "media-caption" : "media-detail-field"} ${className ?? ""}`}
    >
      <span className={inline || labelHidden ? "sr-only" : undefined}>
        {label}
      </span>
      <input
        autoFocus={inline}
        onBlur={() => {
          if (inline) setEditing(false);
        }}
        onKeyDown={(event) => {
          if (inline && (event.key === "Enter" || event.key === "Escape")) {
            event.preventDefault();
            event.stopPropagation();
            setEditing(false);
            requestAnimationFrame(() => button.current?.focus());
          }
        }}
        className="media-text-input"
        onChange={(event) => {
          setDraft(event.target.value);
          onCommit(event.target.value);
        }}
        placeholder={placeholder}
        value={draft}
      />
    </label>
  );
};
