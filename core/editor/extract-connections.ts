import type {
  WritingConnection,
  HeadingIndexEntry,
  ConnectionTargetResolver,
  WritingValue,
  WritingLinkResolver,
} from "./writing-types";
import { writingPageFromUrl } from "@writing-system/host/writing-page-url";
import type { HeadingAnchor } from "../article-model";
import { buildHeadingIndex, headingIndexByBlockId } from "./heading-index";
import { collectConnectionOccurrences } from "./connection-occurrences";
import type {
  WritingConnectionOccurrence,
  WritingIdentity,
} from "@writing-system/host/contracts";
import { LABELS } from "@writing-system/host/user-facing-labels";
import {
  connectionEndpoint,
  connectionIndex,
  connectionPath,
  occurrenceLocation,
  sameWriting,
  type ConnectionRow,
} from "./connection-model";

export type { ConnectionRow } from "./connection-model";
export type IncomingConnectionContext = {
  noteId: string;
  title: string;
  headings: HeadingIndexEntry[];
  selfPage: { slug: string; anchors: HeadingAnchor[] } | null;
};
export type IncomingConnectionsResolver = (
  context: IncomingConnectionContext,
) => WritingConnection[];

export const extractConnections = (
  noteId: string,
  title: string,
  value: WritingValue,
  headings: HeadingIndexEntry[],
  resolveTarget?: ConnectionTargetResolver,
  resolveWritingLink?: WritingLinkResolver,
  identityKind: WritingIdentity["kind"] = "private",
): WritingConnection[] =>
  resolveConnectionOccurrences(
    noteId,
    title,
    collectConnectionOccurrences(value),
    headings,
    resolveTarget,
    resolveWritingLink,
    identityKind,
  );

export const resolveConnectionOccurrences = (
  noteId: string,
  title: string,
  occurrences: WritingConnectionOccurrence[],
  headings: HeadingIndexEntry[],
  resolveTarget?: ConnectionTargetResolver,
  resolveWritingLink?: WritingLinkResolver,
  identityKind: WritingIdentity["kind"] = "private",
  contextId = noteId,
): WritingConnection[] => {
  const byId = headingIndexByBlockId(headings);
  const byPath = new Map(headings.map((heading) => [heading.path[0], heading]));
  const context: WritingIdentity = { kind: identityKind, id: contextId };
  const sourceWriting: WritingIdentity = { kind: identityKind, id: noteId };
  return occurrences.flatMap((occurrence): WritingConnection[] => {
    const heading =
      occurrence.source !== null ? byPath.get(occurrence.source) : undefined;
    const source = connectionEndpoint(
      sourceWriting,
      sameWriting(context, sourceWriting) ? null : title,
      heading?.blockId ?? null,
      heading?.text ?? title,
      occurrence.source !== null && !heading ? "missing" : "resolved",
    );
    const shared = {
      context,
      source,
      occurrence: occurrenceLocation(
        occurrence.referencePath,
        occurrence.publicAnchor,
      ),
      label: occurrence.label ?? heading?.text ?? "",
    };
    if (occurrence.origin === "link") {
      const page = writingPageFromUrl(occurrence.target.url);
      const linked = page ? resolveWritingLink?.(page.slug, page.anchor) : null;
      if (!linked) return [];
      const writing: WritingIdentity = {
        kind: identityKind,
        id: linked.noteId,
      };
      return [
        {
          ...shared,
          referenceId: null,
          origin: "link",
          target: connectionEndpoint(
            writing,
            sameWriting(context, writing) ? null : linked.noteTitle,
            linked.heading?.blockId ?? null,
            linked.heading?.text ?? linked.noteTitle,
          ),
        },
      ];
    }
    const reference = occurrence.target;
    const local =
      reference.targetNoteId === noteId && reference.targetBlockId
        ? byId.get(reference.targetBlockId)
        : undefined;
    const self =
      reference.targetNoteId === noteId && reference.targetBlockId === null;
    const resolved =
      local || self
        ? null
        : resolveTarget?.(
            reference.targetNoteId,
            reference.targetBlockId,
            reference.referenceId,
          );
    const writing: WritingIdentity = {
      kind: identityKind,
      id: local || self ? noteId : (resolved?.noteId ?? reference.targetNoteId),
    };
    return [
      {
        ...shared,
        referenceId: reference.referenceId,
        origin: "reference",
        target: connectionEndpoint(
          writing,
          sameWriting(context, writing) ? null : (resolved?.noteTitle ?? null),
          resolved ? resolved.blockId : reference.targetBlockId,
          local?.text ??
            (self ? title : resolved?.text) ??
            (reference.targetBlockId
              ? "Missing heading"
              : LABELS.missingTarget),
          local || self || resolved ? "resolved" : "missing",
        ),
      },
    ];
  });
};

/** Incoming is the same resolution viewed from its destination, never a second authored relationship. */
export const extractIncomingConnections = (
  selfNoteId: string,
  selfTitle: string,
  selfHeadings: HeadingIndexEntry[],
  others: ({ noteId: string; title: string } & (
    | { value: WritingValue }
    | { headings: HeadingIndexEntry[]; outgoing: WritingConnectionOccurrence[] }
  ))[],
  selfPage?: { slug: string; anchors: HeadingAnchor[] } | null,
): WritingConnection[] => {
  const selfById = headingIndexByBlockId(selfHeadings);
  const selfByAnchor = new Map(
    (selfPage?.anchors ?? []).map((entry) => [entry.anchor, entry.blockId]),
  );
  const resolveTarget: ConnectionTargetResolver = (id, blockId) => {
    if (id !== selfNoteId) return null;
    const heading = blockId ? selfById.get(blockId) : null;
    if (blockId && !heading) return null;
    return {
      noteId: selfNoteId,
      noteTitle: selfTitle,
      blockId,
      text: heading?.text ?? selfTitle,
    };
  };
  const resolveLink: WritingLinkResolver = (slug, anchor) => {
    if (slug !== selfPage?.slug) return null;
    const id = anchor ? selfByAnchor.get(anchor) : null;
    return {
      noteId: selfNoteId,
      noteTitle: selfTitle,
      heading: id ? (selfById.get(id) ?? null) : null,
    };
  };
  return others.flatMap((other) => {
    if (other.noteId === selfNoteId) return [];
    const headings =
      "value" in other
        ? buildHeadingIndex(other.noteId, other.value)
        : other.headings;
    const occurrences =
      "value" in other
        ? collectConnectionOccurrences(other.value)
        : other.outgoing;
    return resolveConnectionOccurrences(
      other.noteId,
      other.title,
      occurrences,
      headings,
      resolveTarget,
      resolveLink,
      "private",
      selfNoteId,
    ).filter(
      (connection) =>
        connection.target.state === "resolved" &&
        sameWriting(connection.context, connection.target.writing),
    );
  });
};

export const connectionCountsByBlockId = (
  connections: WritingConnection[],
): Map<string, number> =>
  new Map(
    [...connectionIndex(connections)].flatMap(([blockId, rows]) =>
      blockId === null ? [] : [[blockId, rows.length]],
    ),
  );

export const connectionRowsAt = (
  blockId: string | null,
  connections: WritingConnection[],
): ConnectionRow[] => connectionIndex(connections).get(blockId) ?? [];

export const connectionCountAt = (
  blockId: string | null,
  connections: WritingConnection[],
): number => connectionRowsAt(blockId, connections).length;

export const connectionAtPath = (
  connections: WritingConnection[],
  path: number[],
): WritingConnection | null =>
  connections.find((connection) => {
    const own = connectionPath(connection);
    return (
      own.length === path.length && own.every((index, i) => index === path[i])
    );
  }) ?? null;
