/**
 * Markdown, honored as it is typed. There is no separate markdown mode and
 * no import step: `## `, `**bold**`, `- `, `$E=mc^2$` simply become what
 * they say, through Plate's own input-rule engine, and the document stays
 * structured JSON throughout — markdown is an input gesture here, never a
 * storage format.
 *
 * Lists use Plate's list plugin and its own rules; other writing gestures
 * live here.
 */

import {
  createBlockFenceInputRule,
  createBlockStartInputRule,
  createMarkInputRule,
  createSlatePlugin,
  type AnyInputRule,
  type InsertTextInputRuleContext,
  type SelectionInputRuleContext,
} from "platejs";
import { MathRules } from "@platejs/math";
import { toggleBulletedList } from "@platejs/list-classic";
import { selectAfterEquation } from "./equation-edits";

/** Block conversions rewrite paragraphs only — never headings, list items,
 *  or code, where the same characters are just text. */
const inParagraph = (context: SelectionInputRuleContext) =>
  context.getBlockEntry()?.[0]?.type === "p";

/** Code is preformatted: marks are discarded at normalization, so applying
 *  them live would only promise styling the document cannot keep. */
const outsideCode = (context: SelectionInputRuleContext) =>
  !context.editor.api.some({ match: { type: ["code_block"] } });

const headingRule = createBlockStartInputRule({
  trigger: " ",
  match: /^#{1,6}$/,
  enabled: inParagraph,
  apply: ({ editor }, match) => {
    // `#` demotes to h2 exactly as a pasted h1 does: the title is the
    // page's only h1, so the body's scale starts one level down.
    const level = Math.min(Math.max(match.text.length, 2), 6);
    editor.tf.delete({ at: match.range });
    editor.tf.setNodes({ type: `h${level}` });
    return true;
  },
});

const plusListRule = createBlockStartInputRule({
  trigger: " ",
  match: "+",
  enabled: inParagraph,
  apply: ({ editor }, match) => {
    editor.tf.delete({ at: match.range });
    toggleBulletedList(editor);
    return true;
  },
});

const dividerRule = createBlockStartInputRule({
  trigger: "-",
  match: "--",
  enabled: inParagraph,
  apply: ({ editor }, match) => {
    editor.tf.delete({ at: match.range });
    editor.tf.setNodes({ type: "divider" });
    // A divider is a void; give the cursor a paragraph to continue in.
    editor.tf.insertNodes({ type: "p", children: [{ text: "" }] });
    return true;
  },
});

const codeFenceRule = createBlockFenceInputRule({
  fence: "```",
  block: "p",
  on: "match",
  apply: ({ editor }, match) => {
    editor.tf.removeNodes({ at: match.path });
    editor.tf.insertNodes(
      { type: "code_block", children: [{ text: "" }] },
      { at: match.path, select: true },
    );
    return true;
  },
});

const markRules = [
  // Longer starts first, so ** resolves as bold before * can read it as
  // an empty italic.
  createMarkInputRule({
    mark: "bold",
    start: "**",
    end: "*",
    trigger: "*",
    enabled: outsideCode,
    priority: 100,
  }),
  createMarkInputRule({
    mark: "bold",
    start: "__",
    end: "_",
    trigger: "_",
    enabled: outsideCode,
    priority: 100,
  }),
  createMarkInputRule({
    mark: "italic",
    start: "*",
    trigger: "*",
    enabled: outsideCode,
  }),
  createMarkInputRule({
    mark: "italic",
    start: "_",
    trigger: "_",
    enabled: outsideCode,
  }),
];

const withCaretAfterEquation = (
  rule: AnyInputRule<unknown>,
): AnyInputRule<unknown> =>
  ({
    ...rule,
    apply: (context: InsertTextInputRuleContext, match: unknown) => {
      const applied = (
        rule.apply as (
          context: InsertTextInputRuleContext,
          match: unknown,
        ) => boolean | void
      )(context, match);
      if (applied) selectAfterEquation(context.editor);
      return applied;
    },
  }) as AnyInputRule<unknown>;

export const MarkdownInputRulesPlugin = createSlatePlugin({
  key: "markdown_input_rules",
  inputRules: [
    headingRule,
    plusListRule,
    dividerRule,
    codeFenceRule,
    ...markRules,
    // TeX delimiters, from the math plugin that owns the node types:
    // $…$ becomes an inline equation, $$ opens an equation block. The
    // inline rule leaves the caret inside the void it just made, so it is
    // wrapped to step out — what follows the closing $ is prose.
    withCaretAfterEquation(
      MathRules.markdown({ variant: "$" }) as AnyInputRule<unknown>,
    ),
    MathRules.markdown({ variant: "$$", on: "match" }),
  ],
});
