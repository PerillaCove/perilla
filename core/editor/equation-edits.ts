/**
 * Caret travel around equation voids. Slate leaves the selection inside a
 * just-inserted void's empty text, where typed characters go nowhere — so
 * every way an equation enters or closes (the $…$ input rule, the toolbar,
 * the TeX editor's Done) steps the caret out through this one helper, to
 * the point where prose naturally continues.
 */

import type { Path, SlateEditor } from "platejs";
import { BaseEquationPlugin, insertInlineEquation } from "@platejs/math";
import { insertWritingBlock, selectBesideBlock } from "./block-edits";

const EQUATION_TYPES = ["equation", "inline_equation"];

/** The equation takes the caret's spot: replace empty prose or split it. */
export const insertEquationBlock = (
  editor: SlateEditor,
  texExpression = "",
) => {
  insertWritingBlock(
    editor,
    {
      type: editor.getType(BaseEquationPlugin.key),
      texExpression,
      children: [{ text: "" }],
    },
    { continueWriting: Boolean(texExpression) },
  );
};

export const selectAfterEquation = (editor: SlateEditor, at?: Path) => {
  const path =
    at ??
    editor.api.above({ match: { type: EQUATION_TYPES }, voids: true })?.[1];
  if (!path) return;
  if (path.length === 1) {
    selectBesideBlock(editor, path);
    return;
  }
  const after = editor.api.after(path);
  if (after) {
    editor.tf.select(after);
    return;
  }
};

const equationSourceFromNode = (node: unknown): string => {
  if (!node || typeof node !== "object") return "";
  const record = node as Record<string, unknown>;
  if (typeof record.text === "string") return record.text;
  if (record.type === "break") return "\n";
  if (
    record.type === "inline_equation" &&
    typeof record.texExpression === "string"
  )
    return record.texExpression;
  if (!Array.isArray(record.children)) return "";
  const separator = record.type === "ul" || record.type === "ol" ? "\n" : "";
  return record.children.map(equationSourceFromNode).join(separator);
};

/** The selection toolbar's contextual math edit: one prose block becomes
 *  inline math; actual block or hard-line boundaries become display math. */
export const insertEquationAtSelection = (editor: SlateEditor) => {
  const selection = editor.selection;
  if (!selection || editor.api.isCollapsed()) return false;
  const texExpression = (editor.api.fragment(selection) as unknown[])
    .map(equationSourceFromNode)
    .join("\n")
    .trim();
  if (!texExpression) return false;
  const displayMode =
    Array.from(editor.api.blocks({ at: selection })).length > 1 ||
    editor.api.some({ at: selection, match: { type: "break" } });
  editor.tf.delete();
  if (displayMode) {
    insertEquationBlock(editor, texExpression);
    return true;
  }
  insertInlineEquation(editor, texExpression);
  selectAfterEquation(editor);
  return true;
};
