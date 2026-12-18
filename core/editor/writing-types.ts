import type { AuthoredConnectionReference } from "@perilla/host/contracts";
export type {
  AuthoredConnectionReference,
  WritingConnection,
} from "@perilla/host/contracts";

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type HeadingType = `h${HeadingLevel}`;
export type ListType = "ul" | "ol";
export type BlockType =
  | "p"
  | HeadingType
  | "image"
  | "image_gallery"
  | "cover"
  | "audio"
  | "connection_card"
  | "divider"
  | ListType
  | "code_block"
  | "table"
  | "diagram"
  | "equation"
  | "embed";
export type InlineType =
  "external_link" | "internal_reference" | "break" | "inline_equation";

export type EditorText = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  strikethrough?: boolean;
  /**
   * Typographic sub/superscript, used by mathematical notation. The names
   * match Plate's mark keys so the editor toggles them directly.
   */
  subscript?: boolean;
  superscript?: boolean;
  [key: string]: unknown;
};

export type ParagraphElement = {
  type: "p";
  children: EditorInline[];
  [key: string]: unknown;
};

export type HeadingElement = {
  type: HeadingType;
  blockId: string;
  /** Authored connections owned by this heading, independent of its words. */
  connections?: AuthoredConnectionReference[];
  children: EditorInline[];
  [key: string]: unknown;
};

export type ExternalLinkElement = {
  type: "external_link";
  url: string;
  /** Public projection only: the exact fragment of this occurrence. */
  publicAnchor?: string;
  children: EditorText[];
  [key: string]: unknown;
};

export type InternalReferenceElement = {
  type: "internal_reference";
  /**
   * Prose uses the same occurrence collection as headings. The editor
   * currently keeps exactly one entry here; the array leaves that product
   * rule independent from the persisted shape.
   */
  connections: AuthoredConnectionReference[];
  /** Public projection only: the exact fragment of this occurrence. */
  publicAnchor?: string;
  children: EditorText[];
  [key: string]: unknown;
};

/** A hard line break inside a block — a new line without a new paragraph. */
export type BreakElement = {
  type: "break";
  children: [{ text: "" }];
  [key: string]: unknown;
};

/**
 * Mathematical notation inside a line of prose. The document stores only
 * the TeX source; every surface renders it with KaTeX. The node names and
 * the `texExpression` prop match Plate's math plugin, so the editor uses
 * the library's own transforms and input rules.
 */
export type InlineEquationElement = {
  type: "inline_equation";
  texExpression: string;
  children: [{ text: "" }];
  [key: string]: unknown;
};

/** Display mathematics: a block of its own, rendered by KaTeX. */
export type EquationElement = {
  type: "equation";
  texExpression: string;
  /**
   * The working: the fuller derivation behind the equation, as one
   * display-mode TeX expression. Concealed everywhere by default — live
   * surfaces reveal it in place on request; the static article and
   * extracted plain text never contain it. Block equations only: an inline
   * equation has no room for the affordance.
   */
  expansion?: string;
  children: [{ text: "" }];
  [key: string]: unknown;
};

export type ImageElement = {
  type: "image";
  assetId: string;
  alt: string;
  caption?: string;
  /** Authored display width in CSS pixels; absent means the full measure. */
  width?: number;
  children: [{ text: "" }];
  [key: string]: unknown;
};

/** One ordered image inside a horizontally scrollable gallery. */
export type ImageGalleryItem = {
  assetId: string;
  alt: string;
  caption?: string;
  /** Restored if the gallery is separated back into individual images. */
  width?: number;
};

/** A body-media sequence whose carousel intent survives with one image. */
export type ImageGalleryElement = {
  type: "image_gallery";
  items: ImageGalleryItem[];
  children: [{ text: "" }];
  [key: string]: unknown;
};

/**
 * The writing's lead image: a wide banner above the title, and the image
 * social cards and search results use. At most one per document, first.
 */
export type CoverElement = {
  type: "cover";
  assetId: string;
  alt: string;
  caption?: string;
  children: [{ text: "" }];
  [key: string]: unknown;
};

/** Audio bytes belong to the writing; these bounded peaks are prepared at upload. */
export type AudioElement = {
  type: "audio";
  assetId: string;
  duration: number;
  peaks: number[];
  title?: string;
  children: [{ text: "" }];
  [key: string]: unknown;
};

export type ConnectionCardElement = {
  type: "connection_card";
  presentation?: "excerpt";
  connections: [AuthoredConnectionReference];
  publicAnchor?: string;
  children: [{ text: "" }];
  [key: string]: unknown;
};

export type DividerElement = {
  type: "divider";
  children: [{ text: "" }];
  [key: string]: unknown;
};

export type ListItemElement = {
  type: "li";
  children: [
    ListItemContentElement,
    ...(ListItemContentElement | ListElement)[],
  ];
  [key: string]: unknown;
};

export type ListItemContentElement = {
  type: "lic";
  children: EditorInline[];
  [key: string]: unknown;
};

export type ListElement = {
  type: ListType;
  children: ListItemElement[];
  [key: string]: unknown;
};

/** Preformatted text. Children are plain text; marks are ignored. */
export type CodeBlockElement = {
  type: "code_block";
  children: EditorText[];
  [key: string]: unknown;
};

/**
 * An interactive island: `component` names an entry in the deterministic
 * embed registry (src/features/writing/embed-registry.ts) and `props` are
 * validated against that entry. Documents never carry code or markup.
 */
export type EmbedElement = {
  type: "embed";
  component: string;
  props: import("@perilla/host/embed-registry").EmbedProps;
  caption?: string;
  children: [{ text: "" }];
  [key: string]: unknown;
};

export type EditorInline =
  | EditorText
  | ExternalLinkElement
  | InternalReferenceElement
  | BreakElement
  | InlineEquationElement;

export type TableCell = {
  type: "td" | "th";
  align?: "left" | "right" | "center";
  colSpan?: number;
  rowSpan?: number;
  children: ParagraphElement[];
  [key: string]: unknown;
};

export type TableElement = {
  type: "table";
  children: { type: "tr"; children: TableCell[]; [key: string]: unknown }[];
  [key: string]: unknown;
};

export type DiagramElement = {
  type: "diagram";
  source: string;
  children: [{ text: "" }];
  [key: string]: unknown;
};

export type EditorElement =
  | TableElement
  | DiagramElement
  | ParagraphElement
  | HeadingElement
  | ImageElement
  | ImageGalleryElement
  | CoverElement
  | AudioElement
  | ConnectionCardElement
  | DividerElement
  | ListElement
  | CodeBlockElement
  | EquationElement
  | EmbedElement;
export type WritingValue = EditorElement[];

export type WritingDocumentV1 = {
  schemaVersion: 1;
  value: WritingValue;
};

export type HeadingIndexEntry = {
  noteId: string;
  blockId: string;
  level: HeadingLevel;
  text: string;
  path: number[];
};

/** A writing or heading resolved in the current reading or editing surface. */
export type ResolvedConnectionTarget = {
  noteId: string;
  noteTitle: string;
  blockId: string | null;
  /** The heading text, or the note title for a whole-note target. */
  text: string;
};

/**
 * Resolves a reference into another note's headings, or null when the
 * surface cannot see that note (unloaded, deleted, or — on a published
 * page — not published). Each surface supplies its own: the editor
 * resolves against the loaded workspace, the reader against the
 * published crossReferences artifact.
 */
export type ConnectionTargetResolver = (
  targetNoteId: string,
  targetBlockId: string | null,
  referenceId: string,
) => ResolvedConnectionTarget | null;

/**
 * A note, as a hyperlink to its published page resolves it — and the heading
 * in it the link's fragment names, when it names one; null heading means
 * the link points at the note as a whole.
 */
export type LinkedWriting = {
  noteId: string;
  noteTitle: string;
  heading: { blockId: string; text: string } | null;
};

/**
 * Resolves a hyperlink to one of our own writing pages — its slug, and the
 * anchor its fragment names, if any — into the note published there, or
 * null when the surface cannot see that note; then the link stays an
 * ordinary link and no connection is derived. The anchor matches exactly
 * against the note's heading anchors as the surface knows them, or not at
 * all: the editor resolves against its publications and the loaded drafts,
 * the reader against the published index and the page's own cross
 * references. A resolver never answers for the current note; a writing
 * linking its own page says nothing new.
 */
export type WritingLinkResolver = (
  slug: string,
  anchor: string | null,
) => LinkedWriting | null;

export type SaveState =
  "clean" | "dirty" | "saving" | "saved" | "error" | "conflict";
