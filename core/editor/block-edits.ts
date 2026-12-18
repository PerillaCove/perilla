import { NodeApi, type Path, type SlateEditor, type TElement } from "platejs";

export const OBJECT_BLOCK_TYPES = [
  "connection_card",
  "equation",
  "diagram",
  "image",
  "audio",
  "image_gallery",
  "embed",
  "divider",
];

/** A real prose position beside a block, shared by navigation and insertion. */
export const selectBesideBlock = (
  editor: SlateEditor,
  path: Path,
  reverse = false,
) => {
  if (path.length !== 1) return;
  const index = path[0];
  // A cover belongs ahead of the body, including newly created typing space.
  if (reverse && editor.children[index]?.type === "cover") return;
  const neighbour = index + (reverse ? -1 : 1);
  const node = editor.children[neighbour];
  // A cell is editable, but its text belongs inside the table.
  if (node && node.type !== "table" && !editor.api.isVoid(node)) {
    const point = reverse
      ? editor.api.end([neighbour])
      : editor.api.start([neighbour]);
    if (point) editor.tf.select(point);
    return;
  }
  editor.tf.insertNodes(
    { type: "p", children: [{ text: "" }] },
    { at: [reverse ? index : index + 1], select: true },
  );
};

/**
 * Plate's removeEmpty removes the paragraph before resolving the insertion
 * selection. Beside a void that selection moves across it. Replace at the
 * paragraph's explicit path instead; ordinary splits remain Plate's job.
 */
export const insertWritingBlock = (
  editor: SlateEditor,
  node: TElement | TElement[],
  { continueWriting = true, atBlockStart = false } = {},
) => {
  editor.tf.withNewBatch(() => {
    const entry =
      editor.selection && editor.api.isCollapsed()
        ? editor.api.above({ block: true })
        : undefined;
    const table = editor.api.above({ match: { type: "table" } });
    if (
      !table &&
      entry?.[0].type === "p" &&
      !NodeApi.string(entry[0]) &&
      !entry[0].children.some((child) => editor.api.isInline(child))
    ) {
      editor.tf.replaceNodes(node, { at: entry[1], select: true });
    } else if (atBlockStart && editor.selection) {
      const index = editor.selection.anchor.path[0];
      const at = editor.children[index]?.type === "cover" ? index + 1 : index;
      editor.tf.insertNodes(node, { at: [at], select: true });
    } else if (table) {
      editor.tf.insertNodes(node, { at: [table[1][0] + 1], select: true });
    } else {
      editor.tf.insertNodes(node, {
        ...(Array.isArray(node)
          ? { match: (_node, path) => path.length === 1 }
          : {}),
        select: true,
      });
    }
    const index = editor.selection?.focus.path[0];
    if (continueWriting && index !== undefined)
      selectBesideBlock(editor, [index]);
  });
};
