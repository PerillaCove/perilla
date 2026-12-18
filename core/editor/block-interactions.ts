import { createPlatePlugin } from "platejs/react";
import type { SlateEditor } from "platejs";
import { selectBesideBlock } from "./block-edits";

const leaveSelectedObject = (editor: SlateEditor, reverse: boolean) => {
  const selection = editor.selection;
  if (!selection || !editor.api.isCollapsed()) return false;
  const index = selection.focus.path[0];
  const node = editor.children[index];
  if (!node || !editor.api.isVoid(node)) return false;
  editor.tf.withNewBatch(() => selectBesideBlock(editor, [index], reverse));
  return true;
};

export const BlockInteractionPlugin = createPlatePlugin({
  key: "block_interactions",
  handlers: {
    onKeyDown: ({ editor, event }) => {
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        (event.key !== "ArrowLeft" && event.key !== "ArrowRight") ||
        (event.target instanceof HTMLElement &&
          event.target.closest(
            'input, textarea, button, [contenteditable="false"]',
          ))
      )
        return;
      if (leaveSelectedObject(editor, event.key === "ArrowLeft"))
        event.preventDefault();
    },
  },
}).overrideEditor(({ editor, tf: { moveLine } }) => ({
  transforms: {
    moveLine(options) {
      if (leaveSelectedObject(editor, options.reverse)) return true;
      const from = editor.selection?.focus.path[0];
      const moved = moveLine(options);
      // Plate knows which visual line leaves the table. Stop on its near
      // side when that move would put the caret inside a read-only block.
      if (
        moved &&
        from !== undefined &&
        editor.children[from]?.type === "table"
      )
        leaveSelectedObject(editor, !options.reverse);
      return moved;
    },
  },
}));
