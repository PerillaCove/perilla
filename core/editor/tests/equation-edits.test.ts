// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createSlateEditor, createSlatePlugin } from "platejs";
import { BaseEquationPlugin, BaseInlineEquationPlugin } from "@platejs/math";
import {
  insertEquationAtSelection,
  insertEquationBlock,
} from "../equation-edits";

const paragraph = (text: string) => ({ type: "p", children: [{ text }] });
const breakNode = { type: "break", children: [{ text: "" }] };
const BreakNodePlugin = createSlatePlugin({
  key: "break",
  node: { isElement: true, isInline: true, isVoid: true, type: "break" },
});

const makeEditor = (value: unknown[]) =>
  createSlateEditor({
    plugins: [BaseEquationPlugin, BaseInlineEquationPlugin, BreakNodePlugin],
    value: value as never,
  });

const types = (editor: { children: unknown[] }) =>
  editor.children.map((node) => (node as { type: string }).type);

const equationTex = (editor: { children: unknown[] }) =>
  (
    editor.children.find(
      (node) => (node as { type?: string }).type === "equation",
    ) as { texExpression?: string } | undefined
  )?.texExpression;

describe("insertEquationBlock", () => {
  it("replaces the empty paragraph the caret sits in", () => {
    const editor = makeEditor([paragraph("above"), paragraph("")]);
    editor.tf.select({ path: [1, 0], offset: 0 });
    insertEquationBlock(editor);
    expect(types(editor)).toEqual(["p", "equation"]);
  });

  it("splits a filled paragraph at the caret", () => {
    const editor = makeEditor([paragraph("abcdef")]);
    editor.tf.select({ path: [0, 0], offset: 3 });
    insertEquationBlock(editor);
    expect(types(editor)).toEqual(["p", "equation", "p"]);
  });
});

describe("insertEquationAtSelection", () => {
  it("does nothing when no text is highlighted", () => {
    const editor = makeEditor([paragraph("abcdef")]);
    editor.tf.select({ path: [0, 0], offset: 3 });
    expect(insertEquationAtSelection(editor)).toBe(false);
    expect(editor.children).toEqual([paragraph("abcdef")]);
  });

  it("turns highlighted text into an inline equation", () => {
    const editor = makeEditor([paragraph("abcdef")]);
    editor.tf.select({
      anchor: { path: [0, 0], offset: 1 },
      focus: { path: [0, 0], offset: 3 },
    });
    insertEquationAtSelection(editor);
    expect(editor.children).toEqual([
      {
        type: "p",
        children: [
          { text: "a" },
          {
            type: "inline_equation",
            texExpression: "bc",
            children: [{ text: "" }],
          },
          { text: "def" },
        ],
      },
    ]);
  });

  it("turns a selection across blocks into one display equation", () => {
    const lines = ["\\begin{gathered}", "a &= b \\\\", "\\end{gathered}"];
    const editor = makeEditor(lines.map(paragraph));
    editor.tf.select({
      anchor: { path: [0, 0], offset: 0 },
      focus: { path: [2, 0], offset: lines[2].length },
    });
    insertEquationAtSelection(editor);
    expect(types(editor)).not.toContain("inline_equation");
    expect(equationTex(editor)).toBe(lines.join("\n"));
  });

  it("turns a selection across an explicit line break into display math", () => {
    const editor = makeEditor([
      {
        type: "p",
        children: [{ text: "a" }, breakNode, { text: "b" }],
      },
    ]);
    editor.tf.select({
      anchor: { path: [0, 0], offset: 0 },
      focus: { path: [0, 2], offset: 1 },
    });
    insertEquationAtSelection(editor);
    expect(types(editor)).not.toContain("inline_equation");
    expect(equationTex(editor)).toBe("a\nb");
  });
});
