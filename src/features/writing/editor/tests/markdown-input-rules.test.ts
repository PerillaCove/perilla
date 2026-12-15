// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createSlateEditor } from "platejs";
import { noteEditorPlugins } from "../editor-plugins";
import type { EditorElement } from "../writing-types";

/**
 * Markdown lands as you type it — these tests drive the same insertText
 * path the browser does, character by character, and assert on the
 * document that results.
 */
const editorTyping = (text: string, value?: unknown[]) => {
  const editor = createSlateEditor({
    plugins: noteEditorPlugins,
    value: (value ?? [{ type: "p", children: [{ text: "" }] }]) as never,
  });
  editor.tf.select(editor.api.end([0]));
  for (const char of text) editor.tf.insertText(char);
  return editor;
};

const block = (editor: { children: unknown[] }, index = 0) =>
  editor.children[index] as EditorElement;

describe("markdown as you type: blocks", () => {
  it("turns leading # marks into headings, starting at h2", () => {
    // The body has no h1 — the title is the page's h1 — so a single # is
    // demoted exactly as a pasted h1 is.
    expect(block(editorTyping("# One")).type).toBe("h2");
    expect(block(editorTyping("## Two")).type).toBe("h2");
    expect(block(editorTyping("### Three")).type).toBe("h3");
    expect(block(editorTyping("###### Six")).type).toBe("h6");
    const heading = block(editorTyping("## The Rift"));
    expect(heading.children).toEqual([{ text: "The Rift" }]);
  });

  it("turns a dash into a bulleted list item", () => {
    const editor = editorTyping("- first");
    expect(block(editor)).toMatchObject({
      type: "ul",
      children: [
        {
          type: "li",
          children: [{ type: "lic", children: [{ text: "first" }] }],
        },
      ],
    });
  });

  it("turns a number into a numbered list item", () => {
    const editor = editorTyping("1. first");
    expect(block(editor)).toMatchObject({
      type: "ol",
      children: [
        {
          type: "li",
          children: [{ type: "lic", children: [{ text: "first" }] }],
        },
      ],
    });
  });

  it("keeps the alternate list markers", () => {
    expect(block(editorTyping("+ first")).type).toBe("ul");
    expect(block(editorTyping("* first")).type).toBe("ul");
    expect(block(editorTyping("1) first")).type).toBe("ol");
  });

  it("turns --- into a divider with the cursor in a fresh paragraph", () => {
    const editor = editorTyping("---");
    expect(block(editor)).toMatchObject({ type: "divider" });
    expect(block(editor, 1)).toMatchObject({ type: "p" });
  });

  it("turns ``` into a code block", () => {
    const editor = editorTyping("```");
    expect(block(editor)).toMatchObject({ type: "code_block" });
  });
});

describe("markdown as you type: marks", () => {
  it("bolds **text**", () => {
    const editor = editorTyping("so **bold** stands");
    expect(block(editor).children).toContainEqual({
      text: "bold",
      bold: true,
    });
  });

  it("italicizes *text* and _text_", () => {
    expect(block(editorTyping("an *aside* here")).children).toContainEqual({
      text: "aside",
      italic: true,
    });
    expect(block(editorTyping("an _aside_ here")).children).toContainEqual({
      text: "aside",
      italic: true,
    });
  });

  it("leaves markdown untouched inside a code block", () => {
    const editor = editorTyping("x = **not bold**", [
      { type: "code_block", children: [{ text: "" }] },
    ]);
    expect(JSON.stringify(editor.children)).not.toContain('"bold":true');
  });
});

describe("mathematics as you type", () => {
  it("turns $tex$ into an inline equation and keeps the prose flowing after it", () => {
    const editor = editorTyping("so $E = mc^2$ holds");
    const children = block(editor).children as {
      type?: string;
      text?: string;
    }[];
    const equation = children.find((c) => c.type === "inline_equation");
    expect(equation).toMatchObject({ texExpression: "E = mc^2" });
    expect(JSON.stringify(block(editor).children)).not.toContain("$");
    // The caret must escape the void it just made: what is typed after the
    // closing $ is prose after the equation, not keystrokes into nowhere.
    expect(children[children.length - 1]).toMatchObject({ text: " holds" });
  });

  it("turns $$ into an equation block", () => {
    const editor = editorTyping("$$");
    expect(block(editor)).toMatchObject({ type: "equation" });
  });

  it("leaves a lone dollar amount alone", () => {
    const editor = editorTyping("costs $5, saves $10 later");
    expect(
      (block(editor).children as { type?: string }[]).some(
        (child) => child.type === "inline_equation",
      ),
    ).toBe(false);
  });
});
