/**
 * In-place editing for the one Connect surface. Internal authored
 * connections and outside web addresses share these transforms, while the
 * document node they produce preserves the semantic distinction.
 */

import { insertWritingBlock } from "./block-edits";
import type { Path, SlateEditor, TRange } from "platejs";
import type { EditableConnection } from "./connection-rules";
import { getInlineText, isHeadingType } from "./writing-document";
import type {
  AuthoredConnectionReference,
  EditorInline,
  HeadingElement,
} from "./writing-types";

type InternalEdit = AuthoredConnectionReference & {
  text: string;
  presentation?: "card" | "excerpt";
};
export type ConnectionEdit = { url: string; text: string } | InternalEdit;

const cardProperties = ({
  referenceId,
  targetNoteId,
  targetBlockId,
  presentation,
}: InternalEdit) => ({
  connections: [{ referenceId, targetNoteId, targetBlockId }],
  presentation:
    presentation === "excerpt" && targetBlockId ? "excerpt" : undefined,
});

const destinationKind = (edit: ConnectionEdit) =>
  "url" in edit ? "external" : "internal";

const connectionNode = (edit: ConnectionEdit) =>
  "url" in edit
    ? {
        type: "external_link",
        url: edit.url,
        children: [{ text: edit.text.trim() || edit.url }],
      }
    : {
        type: "internal_reference",
        connections: [
          {
            referenceId: edit.referenceId,
            targetNoteId: edit.targetNoteId,
            targetBlockId: edit.targetBlockId,
          },
        ],
        children: [{ text: edit.text.trim() }],
      };

export const editConnectionAt = (
  editor: SlateEditor,
  path: Path,
  edit: ConnectionEdit,
) => {
  const entry = editor.api.node(path) as
    [{ type?: string; children: EditorInline[] }, Path] | undefined;
  if (!entry) return;
  if (entry[0].type === "connection_card" && !("url" in edit)) {
    editor.tf.setNodes(cardProperties(edit) as never, { at: path });
    return;
  }
  const currentKind =
    entry[0].type === "external_link"
      ? "external"
      : entry[0].type === "internal_reference"
        ? "internal"
        : null;
  if (
    currentKind === destinationKind(edit) &&
    edit.text === getInlineText(entry[0].children)
  ) {
    editor.tf.setNodes(
      ("url" in edit
        ? { url: edit.url }
        : {
            connections: [
              {
                referenceId: edit.referenceId,
                targetNoteId: edit.targetNoteId,
                targetBlockId: edit.targetBlockId,
              },
            ],
          }) as never,
      { at: path as never },
    );
    return;
  }
  editor.tf.withoutNormalizing(() => {
    editor.tf.removeNodes({ at: path });
    editor.tf.insertNodes(connectionNode(edit) as never, { at: path as never });
  });
};

export const currentConnectionPath = (
  editor: SlateEditor,
  connection: Pick<EditableConnection, "node">,
): Path | null =>
  (editor.api.findPath(connection.node as never) as Path | undefined) ?? null;

export const removeConnection = (
  editor: SlateEditor,
  connection: Pick<EditableConnection, "node">,
): boolean => {
  const at = currentConnectionPath(editor, connection);
  if (!at) return false;
  removeConnectionAt(editor, at);
  return true;
};

/** Removes a connection reached through a graph/marker occurrence path. */
export const removeConnectionAt = (editor: SlateEditor, path: Path) => {
  if (editor.api.node(path)?.[0].type === "connection_card")
    editor.tf.removeNodes({ at: path });
  else editor.tf.unwrapNodes({ at: path });
};

export const addHeadingConnection = (
  editor: SlateEditor,
  path: Path,
  connection: AuthoredConnectionReference,
): boolean => {
  const entry = editor.api.node(path) as [HeadingElement, Path] | undefined;
  if (!entry || !isHeadingType(entry[0].type)) return false;
  editor.tf.setNodes(
    {
      connections: [...(entry[0].connections ?? []), connection],
    } as never,
    { at: path as never },
  );
  return true;
};

export const removeHeadingConnection = (
  editor: SlateEditor,
  path: Path,
  referenceId: string,
): boolean => {
  const entry = editor.api.node(path) as [HeadingElement, Path] | undefined;
  if (!entry || !isHeadingType(entry[0].type)) return false;
  const connections = (entry[0].connections ?? []).filter(
    (connection) => connection.referenceId !== referenceId,
  );
  if (connections.length === (entry[0].connections ?? []).length) return false;
  editor.tf.setNodes(
    { connections: connections.length ? connections : undefined } as never,
    { at: path as never },
  );
  return true;
};

export const editConnection = (
  editor: SlateEditor,
  connection: Pick<EditableConnection, "node">,
  edit: ConnectionEdit,
) => {
  const at = currentConnectionPath(editor, connection);
  if (at) editConnectionAt(editor, at, edit);
};

export function canInsertConnectionCard(editor: SlateEditor) {
  const selection = editor.selection;
  if (!selection || !editor.api.isCollapsed()) return false;
  const block = editor.children[selection.anchor.path[0]];
  return (
    block?.type === "p" && block.children.every((child) => child.text === "")
  );
}

export const insertConnection = (
  editor: SlateEditor,
  at: TRange | null,
  edit: ConnectionEdit,
) => {
  if (at) editor.tf.select(at as never);
  if (!("url" in edit) && edit.presentation) {
    if (!editor.selection) return;
    const excerpt = edit.presentation === "excerpt";
    if (excerpt ? !edit.targetBlockId : !canInsertConnectionCard(editor))
      return;
    insertWritingBlock(
      editor,
      {
        type: "connection_card",
        ...cardProperties(edit),
        children: [{ text: "" }],
      },
      { atBlockStart: excerpt },
    );
    return;
  }
  if (editor.selection) editor.tf.deleteFragment();
  editor.tf.insertFragment([connectionNode(edit)] as never);
};
