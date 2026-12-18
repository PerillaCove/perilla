import type { GraphLayout, HeadingAnchor } from "./types";
export * from "./types";
export * from "./graph-identity";
export * from "./media-types";
export type AuthoredConnectionReference = {
  referenceId: string;
  targetNoteId: string;
  targetBlockId: string | null;
};
export type OutgoingReferenceLookup = AuthoredConnectionReference & {
  presentation?: "card" | "excerpt";
};
export type ResolvedOutgoingReference = {
  referenceId?: string;
  previewImageUrl?: string;
  slug: string;
  noteTitle: string;
  access: "readable" | "locked";
  blockId: string | null;
  anchor: string | null;
  headingText: string | null;
};
export const lockedWritingLinkReferenceId = (slug: string) =>
  `locked-link:${slug}`;
export type PublishedImageWidth = 480 | 960 | 1600;
export type PublishedImage = {
  version: 1;
  width: number;
  height: number;
  widths: PublishedImageWidth[];
};
export type PublishedImages = Record<string, PublishedImage>;
export type WritingRecord = {
  id: string;
  title: string;
  document: unknown;
  version: number;
  updatedAt: string;
  extractedText: string;
  graphLayout?: GraphLayout;
  graphLayoutPending?: boolean;
};
export type PublicationRecord = {
  noteId: string;
  slug: string;
  status: string;
  canonicalUrl: string;
  headingAnchors: HeadingAnchor[];
};
export type AssetRecord = {
  id: string;
  originalFilename: string | null;
  detectedMimeType: string;
  byteSize: number;
};
export type WritingConnectionOccurrence = {
  source: number | null;
  publicAnchor: string | null;
  referencePath: number[];
  label: string | null;
} & (
  | { origin: "reference"; target: AuthoredConnectionReference }
  | { origin: "link"; target: { url: string } }
);

export type PublishedOutgoingConnection = {
  sourceBlockId: string | null;
  sourceAnchor?: string | null;
  sourceText: string;
  targetSlug: string;
  targetBlockId: string | null;
  origin: "reference" | "link";
  label: string;
};
export type PublishedIncomingConnection = Omit<
  PublishedOutgoingConnection,
  "targetSlug"
> & {
  sourceSlug: string;
  sourceTitle: string;
};
export type ReadingSearchResult = {
  slug: string;
  title: string;
  snippet: string;
  rank: number;
  publishedAt: string;
};
