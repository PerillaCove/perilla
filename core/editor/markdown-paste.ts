import type { RootContent, PhrasingContent, List, Definition } from "mdast";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { tsvParseRows } from "d3-dsv";
import {
  createSlatePlugin,
  ElementApi,
  type Descendant,
  type SlateEditor,
} from "platejs";
import {
  normalizeWritingDocument,
  normalizeTable,
  isEditorText,
  getInlineText,
} from "./writing-document";
import type {
  EditorInline,
  EditorText,
  EditorElement,
  ListElement,
  TableElement,
} from "./writing-types";
import { insertWritingBlock } from "./block-edits";
import { normalizeExternalUrl } from "./url-validation";

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
const paragraph = (children: EditorInline[]) => ({
  type: "p" as const,
  children,
});
const voidChildren = (): [{ text: "" }] => [{ text: "" }];

export function markdownBlocks(source: string): EditorElement[];
export function markdownBlocks(
  source: string,
  automatic: true,
): EditorElement[] | null;
export function markdownBlocks(
  source: string,
  automatic = false,
): EditorElement[] | null {
  const tree = parser.parse(source);
  const literal = (node: RootContent) =>
    source.slice(node.position?.start.offset, node.position?.end.offset);
  if (automatic) {
    const structured = tree.children.some((node) => {
      if (node.type !== "paragraph")
        return [
          "heading",
          "thematicBreak",
          "list",
          "math",
          "table",
          "code",
        ].includes(node.type);
      return node.children.some((child) => {
        // Bare URLs belong to the editor's ordinary link-paste handler.
        if (child.type === "link") {
          const spelling = literal(child);
          return spelling.startsWith("[") || spelling.startsWith("<");
        }
        return [
          "emphasis",
          "strong",
          "delete",
          "inlineCode",
          "inlineMath",
          "linkReference",
        ].includes(child.type);
      });
    });
    if (!structured) return null;
  }
  const definitions = new Map<string, Definition>();
  for (const node of tree.children)
    if (node.type === "definition") definitions.set(node.identifier, node);
  const inline = (
    nodes: PhrasingContent[],
    marks: Partial<EditorText> = {},
  ): EditorInline[] =>
    nodes.flatMap((node): EditorInline[] => {
      switch (node.type) {
        case "text":
          return [{ ...marks, text: node.value.replace(/\r?\n/g, " ") }];
        case "emphasis":
          return inline(node.children, { ...marks, italic: true });
        case "strong":
          return inline(node.children, { ...marks, bold: true });
        case "inlineCode":
          return [{ ...marks, code: true, text: node.value }];
        case "delete":
          return inline(node.children, { ...marks, strikethrough: true });
        case "break":
          return [{ type: "break", children: voidChildren() }];
        case "inlineMath":
          return [
            {
              type: "inline_equation",
              texExpression: node.value,
              children: voidChildren(),
            },
          ];
        case "link":
        case "linkReference": {
          const url = normalizeExternalUrl(
            node.type === "link"
              ? node.url
              : (definitions.get(node.identifier)?.url ?? ""),
          );
          const words = inline(node.children, marks);
          return url
            ? [
                {
                  type: "external_link",
                  url,
                  children: words.map((child) =>
                    isEditorText(child)
                      ? child
                      : { text: getInlineText([child]) },
                  ),
                },
              ]
            : words;
        }
        default:
          return [{ ...marks, text: literal(node) }];
      }
    });
  const list = (node: List): ListElement => ({
    type: node.ordered ? "ol" : "ul",
    children: node.children.map((item) => {
      const children: ListElement["children"][number]["children"] = [
        { type: "lic", children: [] },
      ];
      for (const part of item.children) {
        if (part.type === "list") children.push(list(part));
        else {
          const words =
            part.type === "paragraph"
              ? inline(part.children)
              : [{ text: literal(part) }];
          if (item.checked != null && !children[0].children.length)
            words.unshift({ text: item.checked ? "[x] " : "[ ] " });
          if (children.length === 1 && !children[0].children.length)
            children[0].children = words;
          else children.push({ type: "lic", children: words });
        }
      }
      return { type: "li", children };
    }),
  });
  const blocks = tree.children.flatMap((node): unknown[] => {
    switch (node.type) {
      case "paragraph":
        return [paragraph(inline(node.children))];
      case "heading":
        return [{ type: "h" + node.depth, children: inline(node.children) }];
      case "thematicBreak":
        return [{ type: "divider", children: voidChildren() }];
      case "list":
        return [list(node)];
      case "math":
        return [
          {
            type: "equation",
            texExpression: node.value,
            children: voidChildren(),
          },
        ];
      case "code":
        return node.lang?.toLowerCase() === "mermaid"
          ? [{ type: "diagram", source: node.value, children: voidChildren() }]
          : [{ type: "code_block", children: [{ text: node.value }] }];
      case "table": {
        const columns = node.children.reduce(
          (width, row) => Math.max(width, row.children.length),
          0,
        );
        return [
          {
            type: "table",
            children: node.children.map((row, r) => ({
              type: "tr",
              children: Array.from({ length: columns }, (_, c) => ({
                type: r === 0 ? "th" : "td",
                align: node.align?.[c],
                children: [paragraph(inline(row.children[c]?.children ?? []))],
              })),
            })),
          },
        ];
      }
      case "definition":
        return [];
      default:
        return [paragraph([{ text: literal(node) }])];
    }
  });
  return blocks.length
    ? normalizeWritingDocument({ schemaVersion: 1, value: blocks }).value
    : [paragraph([{ text: source }])];
}

function spreadsheetTable(text: string): TableElement | null {
  if (!text.includes("\t")) return null;
  const rows = tsvParseRows(text);
  const width = rows[0]?.length ?? 0;
  if (width < 2 || rows.some((row) => row.length !== width)) return null;
  return {
    type: "table",
    children: rows.map((row) => ({
      type: "tr",
      children: row.map((value) => ({
        type: "td",
        children: [paragraph([{ text: value }])],
      })),
    })),
  };
}

export function insertWritingFragment(
  editor: SlateEditor,
  blocks: EditorElement[],
) {
  // Slate merges the first and last blocks of a fragment with the surrounding
  // text. A complete heading or table must survive a paste midway through prose.
  if (
    blocks.some((block) => block.type !== "p") &&
    !(blocks.length === 1 && blocks[0].type === "table")
  ) {
    insertWritingBlock(editor, blocks, { continueWriting: false });
  } else editor.tf.withNewBatch(() => editor.tf.insertFragment(blocks));
}

// Native clipboard fragments go through the connection and media paste handlers.
// Plain prose stays on Plate's regular paste path, including multi-line list dictation.
export const StructuredPastePlugin = createSlatePlugin({
  key: "writing_structured_paste",
}).overrideEditor(({ editor, tf: { insertData, insertFragment } }) => ({
  transforms: {
    insertFragment(fragment, options) {
      if (options?.at) return insertFragment(fragment, options);
      const table = editor.api.above({ match: { type: "table" } });
      const nodes: Descendant[] = fragment;
      if (
        !table &&
        nodes.some((node) => node.type === "table") &&
        nodes.every(ElementApi.isElement)
      ) {
        const blocks = nodes.map((node) =>
          node.type === "table" ? (normalizeTable(node) ?? node) : node,
        );
        insertWritingBlock(editor, blocks, {
          continueWriting: nodes.length === 1,
        });
        return;
      }
      // A cell holds prose. Keep a mixed passage together beside its table;
      // Plate handles a lone pasted grid as a rectangular cell replacement.
      if (
        table &&
        fragment.some(
          (n) => n.type && n.type !== "p" && !editor.api.isInline(n),
        ) &&
        !(fragment.length === 1 && fragment[0].type === "table")
      ) {
        editor.tf.insertNodes(fragment, {
          at: [table[1][0] + 1],
          select: true,
        });
        return;
      }
      insertFragment(fragment, options);
    },
    insertData(data) {
      const marked = data.getData("text/markdown");
      const text = marked || data.getData("text/plain");
      const html = data.getData("text/html");
      if (editor.api.above({ match: { type: "code_block" } }) && text) {
        editor.tf.insertText(text);
        return;
      }
      if (
        !text ||
        data.files?.length ||
        data.getData("application/x-slate-fragment") ||
        /data-slate-fragment|<(?:table|ul|ol|h[1-6]|img)\b/i.test(html)
      )
        return insertData(data);
      const table = !marked && spreadsheetTable(text);
      if (table) return insertWritingFragment(editor, [table]);
      const blocks = marked ? markdownBlocks(text) : markdownBlocks(text, true);
      if (blocks) {
        insertWritingFragment(editor, blocks);
        return;
      }
      insertData(data);
    },
  },
}));
