/**
 * The line break as an edit. Slate's default soft break types a raw "\n"
 * into the text; this document's one representation of a line break is the
 * break element (imports produce it, normalization repairs strays to it —
 * writing-document.ts), so Shift+Enter makes the element itself.
 */

import type { SlateEditor } from "platejs";

export const insertBreakElement = (editor: SlateEditor) => {
  editor.tf.insertNodes({ type: "break", children: [{ text: "" }] } as never);
  // The caret must land after the void, or the next keystroke goes
  // nowhere — the same escape selectAfterEquation performs.
  const path = editor.api.above({
    match: { type: "break" },
    voids: true,
  })?.[1];
  if (!path) return;
  const after = editor.api.after(path);
  if (after) editor.tf.select(after);
};
