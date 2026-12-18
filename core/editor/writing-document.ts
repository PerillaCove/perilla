import type {
  AuthoredConnectionReference,
  EditorElement,
  EditorInline,
  EditorText,
  HeadingElement,
  HeadingType,
  ImageGalleryItem,
  ListElement,
  ListItemContentElement,
  ListItemElement,
  ListType,
  TableCell,
  TableElement,
  WritingDocumentV1,
  WritingValue,
} from "./writing-types";
import { normalizeExternalUrl } from "./url-validation";
import { normalizeAudio } from "../audio-model";
import {
  getEmbedDefinition,
  normalizeEmbedProps,
} from "../embed-registry";

export const WRITING_DOCUMENT_SCHEMA_VERSION = 1;

export const createEmptyEditorValue = (): WritingValue => [
  {
    type: "p",
    children: [{ text: "" }],
  },
];

export const createEmptyWritingDocument = (): WritingDocumentV1 => ({
  schemaVersion: WRITING_DOCUMENT_SCHEMA_VERSION,
  value: createEmptyEditorValue(),
});

export type IdGenerator = () => string;

export const createBlockId: IdGenerator = () => {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `block-${Math.random().toString(36).slice(2, 12)}`;
};

const headingTypes = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
const listTypes = new Set(["ul", "ol"]);
export const ownsAuthoredConnections = (type: unknown) =>
  isHeadingType(type) ||
  type === "internal_reference" ||
  type === "connection_card";
const connectionOriginAnchorPattern = /^connection-\d+(?:\.\d+)*$/;

/**
 * A prose occurrence's public fragment. Its path and reverse artifact are
 * projected from the same frozen publication; empty paths belong to headings.
 */
export const connectionOriginAnchor = (
  referencePath: readonly number[],
): string | null =>
  referencePath.length > 0 ? `connection-${referencePath.join(".")}` : null;

export const isConnectionOriginAnchor = (value: unknown): value is string =>
  typeof value === "string" && connectionOriginAnchorPattern.test(value);

export const isListType = (type: unknown): type is ListType =>
  typeof type === "string" && listTypes.has(type);

export const isListElement = (node: EditorElement): node is ListElement =>
  node.type === "ul" || node.type === "ol";

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isEditorText = (node: unknown): node is EditorText =>
  isRecord(node) && typeof node.text === "string";

export const isHeadingType = (type: unknown): type is HeadingType =>
  typeof type === "string" && headingTypes.has(type);

export const isHeadingElement = (node: unknown): node is HeadingElement =>
  isRecord(node) &&
  isHeadingType(node.type) &&
  typeof node.blockId === "string";

export const cloneEditorValue = (value: WritingValue): WritingValue =>
  JSON.parse(JSON.stringify(value)) as WritingValue;

const textFromUnknown = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  return "";
};

const normalizeAuthoredConnectionReference = (
  value: unknown,
): AuthoredConnectionReference | null => {
  if (!isRecord(value)) return null;
  const referenceId = textFromUnknown(value.referenceId).trim();
  const targetNoteId = textFromUnknown(value.targetNoteId).trim();
  const targetBlockId =
    value.targetBlockId === null
      ? null
      : typeof value.targetBlockId === "string" && value.targetBlockId.trim()
        ? value.targetBlockId.trim()
        : undefined;
  if (!referenceId || !targetNoteId || targetBlockId === undefined) return null;
  return { referenceId, targetNoteId, targetBlockId };
};

/** Reads valid authored occurrences from the canonical collection. */
export const authoredConnectionTargetsOf = (
  value: unknown,
): AuthoredConnectionReference[] => {
  if (!isRecord(value) || !Array.isArray(value.connections)) return [];
  return value.connections.flatMap((candidate) => {
    const target = normalizeAuthoredConnectionReference(candidate);
    return target ? [target] : [];
  });
};

const normalizeText = (node: unknown): EditorText => {
  const input = isRecord(node) ? node : {};
  const text = textFromUnknown(input.text);
  return {
    // Only supported marks may follow a leaf when line breaks split it.
    // Arbitrary imported payloads would otherwise be copied once per line.
    text,
    ...(input.code === true ? { code: true } : {}),
    ...(input.strikethrough === true ? { strikethrough: true } : {}),
    ...(input.bold === true ? { bold: true } : {}),
    ...(input.italic === true ? { italic: true } : {}),
    ...(input.subscript === true ? { subscript: true } : {}),
    ...(input.superscript === true ? { superscript: true } : {}),
  };
};

const extractTextNodes = (nodes: unknown): EditorText[] => {
  if (!Array.isArray(nodes)) return [{ text: "" }];

  const result: EditorText[] = [];
  for (const node of nodes) {
    if (isEditorText(node)) {
      result.push(normalizeText(node));
      continue;
    }
    if (isRecord(node) && Array.isArray(node.children)) {
      result.push(...extractTextNodes(node.children));
    }
  }
  return result.length > 0 ? result : [{ text: "" }];
};

/**
 * A raw newline in a text run becomes the break element — the document's
 * one representation of a line break (Slate's default soft break types the
 * character instead; the editor now makes the element itself, and this
 * repairs what was written before it did).
 */
const pushTextSplittingNewlines = (out: EditorInline[], node: EditorText) => {
  if (!node.text.includes("\n")) {
    out.push(node);
    return;
  }
  node.text.split("\n").forEach((part, index) => {
    if (index > 0) out.push({ type: "break", children: [{ text: "" }] });
    if (part) out.push({ ...node, text: part });
  });
};

/** Inside a link's or reference's words a break has no seat; a newline
 *  there collapses to the space it visually was. */
const withoutNewlines = (nodes: EditorText[]): EditorText[] =>
  nodes.map((node) =>
    node.text.includes("\n")
      ? { ...node, text: node.text.replace(/\n+/g, " ") }
      : node,
  );

/**
 * Turns persisted inline content into the small set of valid inline nodes the
 * editor and renderers consume, preserving visible words when a wrapper is
 * invalid or deliberately removed.
 */
const normalizeInlineChildren = (
  children: unknown,
  unwrapInternalReferences = false,
): EditorInline[] => {
  if (!Array.isArray(children)) return [{ text: "" }];

  const normalized: EditorInline[] = [];
  for (const child of children) {
    if (isEditorText(child)) {
      pushTextSplittingNewlines(normalized, normalizeText(child));
      continue;
    }
    if (!isRecord(child)) continue;

    if (child.type === "break") {
      normalized.push({ type: "break", children: [{ text: "" }] });
      continue;
    }

    if (child.type === "inline_equation") {
      // An equation with no expression renders as nothing on every surface,
      // so it unwraps to nothing — the same rule as a wordless link.
      if (
        typeof child.texExpression !== "string" ||
        !child.texExpression.trim()
      )
        continue;
      normalized.push({
        ...child,
        type: "inline_equation",
        texExpression: child.texExpression,
        children: [{ text: "" }],
      });
      continue;
    }

    if (child.type === "external_link") {
      const url = normalizeExternalUrl(textFromUnknown(child.url));
      const children = withoutNewlines(extractTextNodes(child.children));
      // A link with no words is invisible on every surface — it cannot be
      // seen, clicked, or edited — so it unwraps like one with a bad URL.
      const wordless = !hasVisibleInlineText(children);
      if (!url || wordless) {
        normalized.push(...children);
        continue;
      }
      normalized.push({
        ...child,
        type: "external_link",
        url,
        children,
      });
      continue;
    }

    if (child.type === "internal_reference") {
      const target = authoredConnectionTargetsOf(child)[0];
      const children = withoutNewlines(extractTextNodes(child.children));
      const wordless = !hasVisibleInlineText(children);
      if (!target || wordless || unwrapInternalReferences) {
        if (!wordless) normalized.push(...children);
        continue;
      }
      normalized.push({
        type: "internal_reference",
        connections: [target],
        ...(isConnectionOriginAnchor(child.publicAnchor)
          ? { publicAnchor: child.publicAnchor }
          : {}),
        children,
      });
      continue;
    }

    for (const text of extractTextNodes(child.children)) {
      pushTextSplittingNewlines(normalized, text);
    }
  }

  return normalized.length > 0 ? normalized : [{ text: "" }];
};

const normalizeList = (node: Record<string, unknown>): ListElement | null => {
  if (!isListType(node.type)) return null;
  const items: ListItemElement[] = Array.isArray(node.children)
    ? node.children.flatMap((candidate) => {
        if (!isRecord(candidate)) return [];
        const children = Array.isArray(candidate.children)
          ? candidate.children
          : [];
        const content: (ListItemContentElement | ListElement)[] = [];
        let inline: unknown[] = [];
        const flushInline = () => {
          if (!inline.length) return;
          content.push({
            type: "lic",
            children: normalizeInlineChildren(inline),
          });
          inline = [];
        };
        // Plain-text paste can split one item into several lic blocks. Keep
        // every block in order; their paths also identify prose connections.
        for (const child of children) {
          if (isRecord(child) && child.type === "lic") {
            flushInline();
            content.push({
              type: "lic",
              children: normalizeInlineChildren(child.children),
            });
          } else if (isRecord(child) && isListType(child.type)) {
            flushInline();
            const nested = normalizeList(child);
            if (nested) content.push(nested);
          } else {
            // Legacy items carried inline nodes directly, without a lic.
            inline.push(child);
          }
        }
        flushInline();
        if (content[0]?.type !== "lic")
          content.unshift({ type: "lic", children: [{ text: "" }] });
        return [
          {
            ...candidate,
            type: "li" as const,
            children: content as ListItemElement["children"],
          },
        ];
      })
    : [];
  if (
    !items.some((item) =>
      item.children.some(
        (child) => child.type !== "lic" || hasVisibleInlineText(child.children),
      ),
    )
  )
    return null;
  return { ...node, type: node.type, children: items };
};

/** Visit list prose in document order, retaining its exact Slate path. */
export const visitListContent = (
  list: ListElement,
  path: number[],
  visit: (content: ListItemContentElement, path: number[]) => void,
): void => {
  list.children.forEach((item, itemIndex) => {
    item.children.forEach((child, childIndex) => {
      const childPath = [...path, itemIndex, childIndex];
      if (child.type === "lic") visit(child, childPath);
      else visitListContent(child, childPath, visit);
    });
  });
};

const boldTableCell = (cell: TableCell) => {
  const words = extractTextNodes(cell.children).filter((run) =>
    run.text.trim(),
  );
  return words.length > 0 && words.every((run) => run.bold);
};

export const normalizeTable = (
  node: Record<string, unknown>,
): TableElement | null => {
  const rows: TableElement["children"] = [];
  for (const row of Array.isArray(node.children) ? node.children : []) {
    if (row?.type !== "tr" || !Array.isArray(row.children)) continue;
    const cells: TableCell[] = [];
    for (const cell of row.children) {
      if (cell?.type !== "td" && cell?.type !== "th") continue;
      const paragraphs: TableCell["children"] = [];
      let inline: unknown[] = [];
      const flush = () => {
        if (inline.length)
          paragraphs.push({
            type: "p",
            children: normalizeInlineChildren(inline),
          });
        inline = [];
      };
      for (const child of Array.isArray(cell.children) ? cell.children : []) {
        if (child?.type === "p") {
          flush();
          paragraphs.push({
            type: "p",
            children: normalizeInlineChildren(child.children),
          });
        } else inline.push(child);
      }
      flush();
      const colSpan = Number(cell.colSpan ?? cell.attributes?.colspan);
      const rowSpan = Number(cell.rowSpan ?? cell.attributes?.rowspan);
      cells.push({
        type: cell.type,
        ...(Number.isInteger(colSpan) && colSpan > 1 && colSpan <= 1000
          ? { colSpan }
          : {}),
        ...(Number.isInteger(rowSpan) && rowSpan > 1 && rowSpan <= 1000
          ? { rowSpan }
          : {}),
        ...(["left", "right", "center"].includes(cell.align)
          ? { align: cell.align }
          : {}),
        children: paragraphs.length
          ? paragraphs
          : [{ type: "p", children: [{ text: "" }] }],
      });
    }
    if (cells.length) rows.push({ type: "tr", children: cells });
  }
  const first = rows[0];
  if (!first) return null;
  // Some clipboards keep only bold text for column labels, including in saved drafts.
  if (
    rows.length > 1 &&
    first.children.every((cell) => cell.type === "td" && boldTableCell(cell)) &&
    rows
      .slice(1)
      .some((row) =>
        row.children.some((cell) => cell.type === "td" && !boldTableCell(cell)),
      )
  ) {
    first.children.forEach((cell) => {
      cell.type = "th";
    });
  }
  return { type: "table", children: rows };
};

export function visitTableParagraphs(
  table: TableElement,
  path: number[],
  visit: (paragraph: TableCell["children"][number], path: number[]) => void,
) {
  table.children.forEach((row, r) =>
    row.children.forEach((cell, c) =>
      cell.children.forEach((p, i) => visit(p, [...path, r, c, i])),
    ),
  );
}

const normalizeBlock = (
  node: unknown,
  generateId: IdGenerator,
): EditorElement | null => {
  if (!isRecord(node)) return null;

  if (node.type === "table") return normalizeTable(node);
  if (node.type === "diagram" && typeof node.source === "string")
    return { type: "diagram", source: node.source, children: [{ text: "" }] };
  if (node.type === "audio") return normalizeAudio(node);

  const normalizeGalleryItem = (value: unknown): ImageGalleryItem | null => {
    if (!isRecord(value) || typeof value.assetId !== "string" || !value.assetId)
      return null;
    return {
      assetId: value.assetId,
      alt: textFromUnknown(value.alt),
      ...(typeof value.caption === "string" ? { caption: value.caption } : {}),
      ...(typeof value.width === "number" &&
      Number.isFinite(value.width) &&
      value.width > 0
        ? { width: value.width }
        : {}),
    };
  };

  if (node.type === "image_gallery") {
    const items = Array.isArray(node.items)
      ? node.items.flatMap((value) => {
          const item = normalizeGalleryItem(value);
          return item ? [item] : [];
        })
      : [];
    if (items.length === 0) return null;
    return {
      type: "image_gallery",
      items,
      children: [{ text: "" }],
    };
  }

  if (node.type === "image") {
    if (typeof node.assetId !== "string" || !node.assetId) return null;
    const canonical = { ...node };
    delete canonical.width;
    return {
      ...canonical,
      type: "image",
      assetId: node.assetId,
      alt: textFromUnknown(node.alt),
      ...(typeof node.caption === "string" ? { caption: node.caption } : {}),
      ...(typeof node.width === "number" &&
      Number.isFinite(node.width) &&
      node.width > 0
        ? { width: node.width }
        : {}),
      children: [{ text: "" }],
    };
  }

  if (node.type === "cover") {
    if (typeof node.assetId !== "string" || !node.assetId) return null;
    return {
      ...node,
      type: "cover",
      assetId: node.assetId,
      alt: textFromUnknown(node.alt),
      ...(typeof node.caption === "string" && node.caption
        ? { caption: node.caption }
        : {}),
      children: [{ text: "" }],
    };
  }

  if (node.type === "connection_card") {
    const target = authoredConnectionTargetsOf(node)[0];
    return target
      ? {
          type: "connection_card",
          ...(node.presentation === "excerpt" && target.targetBlockId
            ? { presentation: "excerpt" as const }
            : {}),
          connections: [target],
          ...(isConnectionOriginAnchor(node.publicAnchor)
            ? { publicAnchor: node.publicAnchor }
            : {}),
          children: [{ text: "" }],
        }
      : null;
  }

  if (node.type === "divider") {
    return {
      ...node,
      type: "divider",
      children: [{ text: "" }],
    };
  }

  if (node.type === "embed") {
    const definition = getEmbedDefinition(node.component);
    if (!definition) return null;
    const props = normalizeEmbedProps(definition, node.props);
    if (!props) return null;
    return {
      ...(typeof node.id === "string" && node.id ? { id: node.id } : {}),
      type: "embed",
      component: definition.key,
      props,
      ...(typeof node.caption === "string" && node.caption
        ? { caption: node.caption }
        : {}),
      children: [{ text: "" }],
    };
  }

  if (node.type === "equation") {
    if (typeof node.texExpression !== "string" || !node.texExpression.trim())
      return null;
    const canonical = { ...node };
    delete canonical.expansion;
    return {
      ...canonical,
      type: "equation",
      texExpression: node.texExpression,
      // The working is kept verbatim, like the expression itself; a blank
      // one disappears. An equation with no expression is dropped above,
      // working and all — a working cannot outlive its equation.
      ...(typeof node.expansion === "string" && node.expansion.trim()
        ? { expansion: node.expansion }
        : {}),
      children: [{ text: "" }],
    };
  }

  if (node.type === "code_block") {
    const text = extractTextNodes(node.children)
      .map((child) => child.text)
      .join("");
    return { ...node, type: "code_block", children: [{ text }] };
  }

  if (isListType(node.type)) {
    return normalizeList(node);
  }

  if (isHeadingType(node.type)) {
    const storedConnections = authoredConnectionTargetsOf(node);
    const canonical = { ...node };
    delete canonical.connections;
    return {
      ...canonical,
      // The title is the page's only h1, so the body starts at h2. Pasted
      // content routinely carries an h1; demoting it here means "start at h2"
      // is something a writer cannot get wrong rather than something they have
      // to remember. The blockId is untouched — it is identity, and changing
      // it would orphan every connection pointing at this heading.
      type: node.type === "h1" ? "h2" : node.type,
      blockId:
        typeof node.blockId === "string" && node.blockId.trim()
          ? node.blockId
          : generateId(),
      ...(storedConnections.length ? { connections: storedConnections } : {}),
      // A heading owns authored occurrences at the block; its words stay
      // ordinary heading text rather than becoming a prose reference.
      children: normalizeInlineChildren(node.children, true),
    };
  }

  if (node.type === "p" || Array.isArray(node.children)) {
    return {
      ...node,
      type: "p",
      children: normalizeInlineChildren(node.children),
    };
  }

  return null;
};

const readPersistedValue = (persisted: unknown): unknown => {
  if (Array.isArray(persisted)) return persisted;
  if (!isRecord(persisted)) return null;

  if (Array.isArray(persisted.value)) return persisted.value;
  if (persisted.schemaVersion === 1 && Array.isArray(persisted.value)) {
    return persisted.value;
  }
  if (persisted.type === "plain-text") {
    return [
      {
        type: "p",
        children: [{ text: textFromUnknown(persisted.content) }],
      },
    ];
  }
  if (Array.isArray(persisted.content)) return persisted.content;
  if (typeof persisted.content === "string") {
    return [
      {
        type: "p",
        children: [{ text: persisted.content }],
      },
    ];
  }

  return null;
};

export const ensureHeadingIds = (
  value: WritingValue,
  generateId: IdGenerator = createBlockId,
) => {
  const seen = new Set<string>();
  let changed = false;
  const next = value.map((node) => {
    if (!isHeadingType(node.type)) return node;
    const current = typeof node.blockId === "string" ? node.blockId.trim() : "";
    if (current && !seen.has(current)) {
      seen.add(current);
      return node;
    }
    const blockId = generateId();
    seen.add(blockId);
    changed = true;
    return { ...node, blockId };
  });
  return { value: next, changed };
};

/**
 * A cover is the writing's lead image, so exactly one can exist and it
 * belongs at the top. Extras become ordinary images rather than being
 * discarded — moving a cover down the document should not delete a picture.
 */
const hoistCover = (blocks: EditorElement[]): EditorElement[] => {
  const coverIndex = blocks.findIndex((node) => node.type === "cover");
  if (coverIndex === -1) return blocks;
  const cover = blocks[coverIndex];
  const rest = blocks
    .filter((_, index) => index !== coverIndex)
    .map((node): EditorElement =>
      node.type === "cover"
        ? { ...node, type: "image", children: [{ text: "" }] }
        : node,
    );
  return [cover, ...rest];
};

/** Canonical blocks are fresh objects, so this repair cannot mutate the input.
 * Reserve every stored ID before assigning deterministic names to old copies;
 * publish collection, projection, and rendering normalize independently. */
const repairConnectionIds = (value: WritingValue) => {
  const references: AuthoredConnectionReference[] = [];
  const visit = (nodes: unknown[]) => {
    for (const node of nodes) {
      if (!isRecord(node)) continue;
      if (
        ownsAuthoredConnections(node.type) &&
        Array.isArray(node.connections)
      ) {
        references.push(...(node.connections as AuthoredConnectionReference[]));
      }
      if (Array.isArray(node.children)) visit(node.children);
    }
  };
  visit(value);
  const reserved = new Set(
    references.map((reference) => reference.referenceId),
  );
  const seen = new Set<string>();
  let copy = 0;
  for (const reference of references) {
    if (seen.has(reference.referenceId)) {
      let id: string;
      do {
        id = `connection-copy-${++copy}`;
      } while (reserved.has(id));
      reference.referenceId = id;
      reserved.add(id);
    }
    seen.add(reference.referenceId);
  }
};

export const normalizeWritingDocument = (
  persisted: unknown,
  generateId: IdGenerator = createBlockId,
): WritingDocumentV1 => {
  const rawValue = readPersistedValue(persisted);
  const blocks = Array.isArray(rawValue)
    ? hoistCover(
        rawValue
          .map((node) => normalizeBlock(node, generateId))
          .filter((node): node is EditorElement => node !== null),
      )
    : [];

  const baseValue = blocks.length > 0 ? blocks : createEmptyEditorValue();
  const withIds = ensureHeadingIds(baseValue, generateId).value;
  repairConnectionIds(withIds);

  return {
    schemaVersion: WRITING_DOCUMENT_SCHEMA_VERSION,
    value: withIds,
  };
};

export const serializeWritingDocument = (
  value: WritingValue,
  generateId: IdGenerator = createBlockId,
): WritingDocumentV1 =>
  normalizeWritingDocument({ schemaVersion: 1, value }, generateId);

export const extractPlainText = (value: WritingValue) =>
  value
    .map((node) => {
      if (node.type === "table")
        return node.children
          .map((row) =>
            row.children
              .map((cell) =>
                cell.children.map((p) => getInlineText(p.children)).join(" "),
              )
              .join("\t"),
          )
          .join("\n");
      if (node.type === "diagram") return node.source;
      if (node.type === "image")
        return [node.alt, node.caption].filter(Boolean).join(" ");
      if (node.type === "audio") return node.title ?? "";
      if (node.type === "image_gallery")
        return node.items
          .map((item) => [item.alt, item.caption].filter(Boolean).join(" "))
          .filter(Boolean)
          .join("\n");
      // The cover's alt describes the writing, not a passage in it; including
      // it would put the same words at the head of every derived description.
      // Its caption is visible prose, so that does count.
      if (node.type === "cover") return node.caption ?? "";
      if (node.type === "divider") return "";
      // The TeX source is the equation's only textual form, so it is what
      // search and derived descriptions get to see.
      if (node.type === "equation") return node.texExpression;
      if (node.type === "embed")
        return [node.props?.title, node.caption].filter(Boolean).join(" ");
      if (isListElement(node)) {
        const lines: string[] = [];
        visitListContent(node, [], (content) => {
          const text = getInlineText(content.children);
          if (text) lines.push(text);
        });
        return lines.join("\n");
      }
      return getInlineText(node.children);
    })
    .filter(Boolean)
    .join("\n")
    .slice(0, 20_000);

export const getInlineText = (
  children: EditorInline[] | EditorText[],
): string =>
  children
    .map((child) => {
      if (isEditorText(child)) return child.text;
      if (child.type === "inline_equation")
        return typeof child.texExpression === "string"
          ? child.texExpression
          : "";
      return getInlineText(child.children);
    })
    .join("");

/** The one definition of whether inline content has words to preserve. */
export const hasVisibleInlineText = (
  children: EditorInline[] | EditorText[],
): boolean => getInlineText(children).trim().length > 0;
