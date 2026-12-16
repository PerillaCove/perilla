// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createSlateEditor, createSlatePlugin } from "platejs";
import { insertBreakElement } from "../break-edits";

// The node shape BreakPlugin gives the editor (editor-plugins.tsx), minus
// the component a headless test has no use for.
const BreakNodePlugin = createSlatePlugin({
  key: "break",
  node: { isElement: true, isInline: true, isVoid: true, type: "break" },
});

const makeEditor = (value: unknown[]) =>
  createSlateEditor({ plugins: [BreakNodePlugin], value: value as never });

const breakNode = { type: "break", children: [{ text: "" }] };

describe("insertBreakElement", () => {
  it("inserts the break element mid-text, never a raw newline", () => {
    const editor = makeEditor([{ type: "p", children: [{ text: "ab" }] }]);
    editor.tf.select({ path: [0, 0], offset: 1 });
    insertBreakElement(editor);
    expect(editor.children).toEqual([
      {
        type: "p",
        children: [{ text: "a" }, breakNode, { text: "b" }],
      },
    ]);
  });

  it("lands the caret after the break, so typing continues on the new line", () => {
    const editor = makeEditor([{ type: "p", children: [{ text: "ab" }] }]);
    editor.tf.select({ path: [0, 0], offset: 1 });
    insertBreakElement(editor);
    editor.tf.insertText("c");
    expect(editor.children).toEqual([
      {
        type: "p",
        children: [{ text: "a" }, breakNode, { text: "cb" }],
      },
    ]);
  });

  it("gives a break at a block's end a place to type after", () => {
    const editor = makeEditor([{ type: "p", children: [{ text: "ab" }] }]);
    editor.tf.select({ path: [0, 0], offset: 2 });
    insertBreakElement(editor);
    editor.tf.insertText("c");
    const [paragraph] = editor.children as [{ children: unknown[] }];
    expect(paragraph.children[paragraph.children.length - 1]).toEqual({
      text: "c",
    });
  });
});

describe("BreakPlugin", () => {
  it("routes the editor's own soft break through the break element", async () => {
    // The override is the wiring that keeps Slate's default — a raw "\n"
    // typed into the text — out of documents for good.
    const { BreakPlugin } = await import("../editor-plugins");
    const editor = createSlateEditor({
      plugins: [BreakPlugin],
      value: [{ type: "p", children: [{ text: "ab" }] }] as never,
    });
    editor.tf.select({ path: [0, 0], offset: 1 });
    editor.tf.insertSoftBreak();
    expect(editor.children).toEqual([
      {
        type: "p",
        children: [{ text: "a" }, breakNode, { text: "b" }],
      },
    ]);
  });
});
