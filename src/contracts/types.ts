export type HeadingAnchor = {
  blockId: string;
  anchor: string;
  text: string;
  level?: number;
  previewImageAssetId?: string | null;
};
export type GraphLayout = Readonly<Record<string, { x: number; y: number }>>;
export type WritingIdentity =
  { kind: "private"; id: string } | { kind: "published"; id: string };

export type ConnectionPlace =
  { kind: "writing"; blockId: null } | { kind: "heading"; blockId: string };

export type ConnectionEndpoint = {
  writing: WritingIdentity;
  place: ConnectionPlace;
  title: string | null;
  text: string;
} & ({ state: "resolved" } | { state: "missing" });

export type ConnectionOccurrenceLocation =
  | {
      kind: "inline";
      locator:
        | { kind: "path"; path: number[]; anchor?: string }
        | { kind: "anchor"; anchor: string };
    }
  | { kind: "context"; anchor?: string };

/** A surface's resolved view; the authored occurrence remains in its source document. */
export type WritingConnection = {
  context: WritingIdentity;
  source: ConnectionEndpoint;
  target: ConnectionEndpoint;
  occurrence: ConnectionOccurrenceLocation;
  /** Reverse artifacts may omit the authored ID; hyperlinks do not have one. */
  referenceId: string | null;
  origin: "reference" | "link";
  label: string;
};

/** A hyperlink to a public writing page, optionally naming a heading. */
export type WritingLinkTarget = {
  slug: string;
  anchor: string | null;
};

export type PublishedWritingDirectoryEntry = {
  slug: string;
  title: string;
  /** Former addresses, all pointing directly to this publication. */
  aliases?: string[];
  /** Published heading identity, never the current private draft's headings. */
  headingAnchors?: HeadingAnchor[];
};
