// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createSlateEditor } from "platejs";
import { noteEditorPlugins } from "../editor-plugins";
import {
  addHeadingConnection,
  editConnection,
  editConnectionAt,
  insertConnection,
  removeHeadingConnection,
  removeConnection,
} from "../connection-edits";
import { editableConnectionAtPath } from "../connection-rules";
import { getInlineText } from "../writing-document";

const editorWith = (value: unknown[]) =>
  createSlateEditor({ plugins: noteEditorPlugins, value: value as never });

const paragraphChildren = (editor: ReturnType<typeof editorWith>) =>
  (editor.children[0] as { children: unknown[] }).children;

describe("authored connection editing", () => {
  it("lets one heading own several canonical authored connections", () => {
    const editor = editorWith([
      {
        type: "h2",
        blockId: "source",
        children: [{ text: "A living system" }],
      },
    ]);

    addHeadingConnection(editor, [0], {
      referenceId: "ref-soil",
      targetNoteId: "garden",
      targetBlockId: "soil",
    });
    addHeadingConnection(editor, [0], {
      referenceId: "ref-water",
      targetNoteId: "garden",
      targetBlockId: "water",
    });

    expect(editor.children[0]).toMatchObject({
      children: [{ text: "A living system" }],
      connections: [
        {
          referenceId: "ref-soil",
          targetNoteId: "garden",
          targetBlockId: "soil",
        },
        {
          referenceId: "ref-water",
          targetNoteId: "garden",
          targetBlockId: "water",
        },
      ],
    });

    expect(removeHeadingConnection(editor, [0], "ref-soil")).toBe(true);
    expect(editor.children[0]).toMatchObject({
      connections: [
        {
          referenceId: "ref-water",
          targetNoteId: "garden",
          targetBlockId: "water",
        },
      ],
    });
  });

  it("turns selected prose into the canonical internal connection", () => {
    const editor = editorWith([
      { type: "p", children: [{ text: "Visit the garden" }] },
    ]);

    insertConnection(
      editor,
      {
        anchor: { path: [0, 0], offset: 6 },
        focus: { path: [0, 0], offset: 16 },
      },
      {
        referenceId: "ref-garden",
        targetNoteId: "note-garden",
        targetBlockId: null,
        text: "the garden",
      },
    );

    expect(paragraphChildren(editor)).toContainEqual({
      type: "internal_reference",
      connections: [
        {
          referenceId: "ref-garden",
          targetNoteId: "note-garden",
          targetBlockId: null,
        },
      ],
      children: [{ text: "the garden" }],
    });
  });

  it("preserves the exact whitespace around selected prose", () => {
    const editor = editorWith([
      { type: "p", children: [{ text: "Visit the garden today." }] },
    ]);

    insertConnection(
      editor,
      {
        anchor: { path: [0, 0], offset: 6 },
        focus: { path: [0, 0], offset: 16 },
      },
      {
        referenceId: "ref-garden",
        targetNoteId: "note-garden",
        targetBlockId: null,
        text: "the garden",
      },
    );

    expect(getInlineText(paragraphChildren(editor) as never)).toBe(
      "Visit the garden today.",
    );
  });

  it("inserts the destination name at a caret when no words were selected", () => {
    const editor = editorWith([{ type: "p", children: [{ text: "Visit " }] }]);
    const point = { path: [0, 0], offset: 6 };

    insertConnection(
      editor,
      { anchor: point, focus: point },
      {
        referenceId: "ref-soil",
        targetNoteId: "note-garden",
        targetBlockId: "b-soil",
        text: "Soil",
      },
    );

    expect(getInlineText(paragraphChildren(editor) as never)).toBe(
      "Visit Soil",
    );
  });

  it("retargets connected text without changing its words or marks", () => {
    const editor = editorWith([
      {
        type: "p",
        children: [
          { text: "See " },
          {
            type: "internal_reference",
            connections: [
              {
                referenceId: "ref-garden",
                targetNoteId: "note-garden",
                targetBlockId: null,
              },
            ],
            children: [{ text: "the garden", italic: true }],
          },
        ],
      },
    ]);
    const editable = editableConnectionAtPath(editor.children as never, [0, 1]);

    editConnection(editor, editable!, {
      referenceId: "ref-garden",
      targetNoteId: "note-garden",
      targetBlockId: "b-soil",
      text: "the garden",
    });

    expect(paragraphChildren(editor)[1]).toEqual({
      type: "internal_reference",
      connections: [
        {
          referenceId: "ref-garden",
          targetNoteId: "note-garden",
          targetBlockId: "b-soil",
        },
      ],
      children: [{ text: "the garden", italic: true }],
    });
  });

  it("uses the same edit operation for an outside web address", () => {
    const editor = editorWith([
      {
        type: "p",
        children: [
          {
            type: "internal_reference",
            connections: [
              {
                referenceId: "ref-garden",
                targetNoteId: "note-garden",
                targetBlockId: null,
              },
            ],
            children: [{ text: "the garden" }],
          },
        ],
      },
    ]);
    const editable = editableConnectionAtPath(editor.children as never, [0, 0]);

    editConnection(editor, editable!, {
      url: "https://example.com/",
      text: "elsewhere",
    });

    expect(paragraphChildren(editor)).toContainEqual({
      type: "external_link",
      url: "https://example.com/",
      children: [{ text: "elsewhere" }],
    });
  });

  it("removes either kind while keeping its words", () => {
    const editor = editorWith([
      {
        type: "p",
        children: [
          { text: "See " },
          {
            type: "internal_reference",
            connections: [
              {
                referenceId: "ref-garden",
                targetNoteId: "note-garden",
                targetBlockId: null,
              },
            ],
            children: [{ text: "the garden" }],
          },
        ],
      },
    ]);
    const editable = editableConnectionAtPath(editor.children as never, [0, 1]);

    expect(removeConnection(editor, editable!)).toBe(true);
    expect(getInlineText(paragraphChildren(editor) as never)).toBe(
      "See the garden",
    );
  });

  it("removes an authored connection when backspace erases its last word", () => {
    const editor = editorWith([
      {
        type: "p",
        children: [
          { text: "See " },
          {
            type: "internal_reference",
            connections: [
              {
                referenceId: "ref-garden",
                targetNoteId: "note-garden",
                targetBlockId: null,
              },
            ],
            children: [{ text: "x" }],
          },
          { text: " today" },
        ],
      },
    ]);
    const point = { path: [0, 1, 0], offset: 1 };
    editor.tf.select({ anchor: point, focus: point });

    editor.tf.deleteBackward("character");

    expect(paragraphChildren(editor)).not.toContainEqual(
      expect.objectContaining({ type: "internal_reference" }),
    );
    expect(getInlineText(paragraphChildren(editor) as never)).toBe(
      "See  today",
    );
  });
});

it("inserts a standalone card and leaves a writing caret after it", () => {
  const editor = editorWith([{ type: "p", children: [{ text: "" }] }]);
  const point = { path: [0, 0], offset: 0 };
  insertConnection(
    editor,
    { anchor: point, focus: point },
    {
      referenceId: "garden-ref",
      targetNoteId: "garden",
      targetBlockId: null,
      text: "Garden",
      presentation: "card",
    },
  );
  expect(editor.children[0]).toMatchObject({
    type: "connection_card",
    connections: [
      {
        referenceId: "garden-ref",
        targetNoteId: "garden",
        targetBlockId: null,
      },
    ],
  });
  expect(editor.selection?.anchor.path).toEqual([1, 0]);
  editConnectionAt(editor, [0], {
    referenceId: "garden-ref",
    targetNoteId: "new-garden",
    targetBlockId: "soil",
    text: "Soil",
    presentation: "card",
  });
  expect(editor.children[0]).toMatchObject({
    type: "connection_card",
    connections: [
      {
        referenceId: "garden-ref",
        targetNoteId: "new-garden",
        targetBlockId: "soil",
      },
    ],
  });
});
