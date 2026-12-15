/**
 * A node's own transforms: `patch` merges props, `remove` deletes the node.
 * Both are ordinary history steps — removal is one ⌘Z away, which is why
 * the media cards' Remove needs no confirmation.
 *
 * The path is resolved at CALL time, never captured at render: a card does
 * not re-render when blocks above it move (useNodePath says so itself), and
 * a commit through a remembered index lands on whatever node has since
 * taken that address — the field shows the writer's words, autosave says
 * Saved, and the words were written onto the wrong block.
 *
 * "Call time" is as fresh as the last committed render: in the browser
 * findPath reads maps refreshed during render, so a structural transform
 * followed by patch/remove in the SAME tick may still see the old address.
 * Commits from user interaction (every caller here) always follow a
 * render; do not chain a transform and an edit synchronously.
 */

import type { SlateEditor, TElement } from "platejs";
import { useEditorRef } from "platejs/react";

export const nodeEdits = (editor: SlateEditor, element: TElement) => ({
  path: () => editor.api.findPath(element),
  patch(props: Record<string, unknown>) {
    const at = editor.api.findPath(element);
    if (!at) return;
    editor.tf.setNodes(props as never, { at });
  },
  remove() {
    const at = editor.api.findPath(element);
    if (!at) return;
    editor.tf.removeNodes({ at });
  },
});

export const useNodeEdits = (element: TElement) =>
  nodeEdits(useEditorRef(), element);
