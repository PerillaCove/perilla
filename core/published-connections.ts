/**
 * Public connection extraction from one published document. The reader and
 * publish-time artifact both use this seam, so a link/reference cannot mean
 * one thing while reading and another while building reverse connections.
 */

import type {
  PublishedOutgoingConnection,
  PublishedIncomingConnection,
  PublishedWritingDirectoryEntry,
} from "@writing-system/host/contracts";
import {
  outgoingReferenceIndex,
  type ResolvedOutgoingReference,
} from "./article-model";
import { resolveConnectionOccurrences } from "./editor/extract-connections";
import { collectConnectionOccurrences } from "./editor/connection-occurrences";
import { buildHeadingIndex } from "./editor/heading-index";
import { connectionOriginAnchor } from "./editor/writing-document";
import {
  connectionAnchor,
  connectionEndpoint,
  connectionPath,
  isLocalEndpoint,
  occurrenceLocation,
} from "./editor/connection-model";
import type {
  ConnectionTargetResolver,
  WritingConnection,
  WritingValue,
  WritingLinkResolver,
} from "./editor/writing-types";

export type {
  PublishedOutgoingConnection,
  PublishedIncomingConnection,
  PublishedWritingDirectoryEntry,
} from "@writing-system/host/contracts";

export const extractPublishedConnections = ({
  value,
  slug,
  title,
  crossReferences,
  writings,
  selfNoteId,
}: {
  value: WritingValue;
  slug: string;
  title: string;
  crossReferences?: ResolvedOutgoingReference[];
  writings: PublishedWritingDirectoryEntry[];
  selfNoteId?: string;
}): WritingConnection[] => {
  const headings = buildHeadingIndex(slug, value);
  const refs = outgoingReferenceIndex(
    crossReferences,
    writings,
    selfNoteId === undefined ? "public" : "private",
  );
  const resolveTarget: ConnectionTargetResolver = (
    noteId,
    blockId,
    referenceId,
  ) => {
    const ref = refs.resolve({
      referenceId: referenceId ?? "",
      targetNoteId: noteId,
      targetBlockId: blockId,
    });
    return ref
      ? {
          noteId: ref.slug,
          noteTitle: ref.noteTitle,
          blockId: selfNoteId === undefined ? ref.blockId : blockId,
          text: ref.headingText ?? ref.noteTitle,
        }
      : null;
  };
  const titleBySlug = new Map(
    writings.map((writing) => [writing.slug, writing.title]),
  );
  const refsByPage = new Map(
    [...refs.byTarget.values()].flatMap((ref) =>
      ref.anchor ? [[`${ref.slug}#${ref.anchor}`, ref] as const] : [],
    ),
  );
  const resolveWritingLink: WritingLinkResolver = (targetSlug, anchor) => {
    if (targetSlug === slug) return null;
    const noteTitle = titleBySlug.get(targetSlug);
    if (noteTitle === undefined) return null;
    const ref = anchor ? refsByPage.get(`${targetSlug}#${anchor}`) : undefined;
    const heading =
      ref?.blockId && ref.headingText
        ? { blockId: ref.blockId, text: ref.headingText }
        : null;
    return {
      noteId: targetSlug,
      noteTitle,
      heading,
    };
  };
  const occurrences = collectConnectionOccurrences(value).map((occurrence) =>
    occurrence.origin === "reference" &&
    occurrence.target.targetNoteId === (selfNoteId ?? slug)
      ? { ...occurrence, target: { ...occurrence.target, targetNoteId: slug } }
      : occurrence,
  );
  return resolveConnectionOccurrences(
    slug,
    title,
    occurrences,
    headings,
    resolveTarget,
    resolveWritingLink,
    "published",
  ).filter((connection) => connection.target.state === "resolved");
};

export const publishedSourceAnchor = (connection: WritingConnection) =>
  connectionAnchor(connection) ??
  connectionOriginAnchor(connectionPath(connection));

export const snapshotOutgoingConnections = (
  connections: WritingConnection[],
): PublishedOutgoingConnection[] =>
  connections.flatMap((connection) =>
    !isLocalEndpoint(connection, connection.target)
      ? [
          {
            sourceBlockId: connection.source.place.blockId,
            sourceAnchor: publishedSourceAnchor(connection),
            sourceText: connection.source.text,
            targetSlug: connection.target.writing.id,
            targetBlockId: connection.target.place.blockId,
            origin: connection.origin,
            label: connection.label,
          },
        ]
      : [],
  );

/** Turns a public reverse-projection row into the connection shape every
 * marker and popover already understands. */
export const hydratePublishedIncomingConnections = ({
  slug,
  title,
  headings,
  incoming,
}: {
  slug: string;
  title: string;
  headings: { blockId: string; text: string }[];
  incoming: PublishedIncomingConnection[];
}): WritingConnection[] => {
  const headingText = new Map(
    headings.map((heading) => [heading.blockId, heading.text]),
  );
  return incoming.map((connection) => ({
    context: { kind: "published", id: slug },
    referenceId: null,
    source: connectionEndpoint(
      { kind: "published", id: connection.sourceSlug },
      connection.sourceTitle,
      connection.sourceBlockId,
      connection.sourceText,
    ),
    target: connectionEndpoint(
      { kind: "published", id: slug },
      null,
      connection.targetBlockId,
      connection.targetBlockId
        ? (headingText.get(connection.targetBlockId) ?? title)
        : title,
    ),
    origin: connection.origin,
    occurrence: occurrenceLocation([], connection.sourceAnchor),
    label: connection.label,
  }));
};
