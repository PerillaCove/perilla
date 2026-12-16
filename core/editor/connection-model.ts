import type {
  ConnectionEndpoint,
  ConnectionOccurrenceLocation,
  WritingConnection,
  WritingIdentity,
} from "@writing-system/host/contracts";
import { isConnectionOriginAnchor } from "./writing-document";

export const sameWriting = (a: WritingIdentity, b: WritingIdentity) =>
  a.kind === b.kind && a.id === b.id;

export const isLocalEndpoint = (
  connection: WritingConnection,
  endpoint: ConnectionEndpoint,
) => sameWriting(connection.context, endpoint.writing);

export const crossesWritings = (connection: WritingConnection) =>
  !sameWriting(connection.source.writing, connection.target.writing);

export const connectionEndpoint = (
  writing: WritingIdentity,
  title: string | null,
  blockId: string | null,
  text: string,
  state: ConnectionEndpoint["state"] = "resolved",
): ConnectionEndpoint => ({
  writing,
  title,
  text,
  state,
  place:
    blockId === null
      ? { kind: "writing", blockId: null }
      : { kind: "heading", blockId },
});

export const occurrenceLocation = (
  path: number[],
  anchor?: string | null,
): ConnectionOccurrenceLocation =>
  path.length
    ? {
        kind: "inline",
        locator: { kind: "path", path, ...(anchor ? { anchor } : {}) },
      }
    : isConnectionOriginAnchor(anchor)
      ? { kind: "inline", locator: { kind: "anchor", anchor: anchor! } }
      : { kind: "context", ...(anchor ? { anchor } : {}) };

const NO_PATH: number[] = [];
export const connectionPath = (connection: WritingConnection): number[] =>
  connection.occurrence.kind === "inline" &&
  connection.occurrence.locator.kind === "path"
    ? connection.occurrence.locator.path
    : NO_PATH;

export const connectionAnchor = (
  connection: WritingConnection,
): string | null =>
  connection.occurrence.kind === "context"
    ? (connection.occurrence.anchor ?? null)
    : (connection.occurrence.locator.anchor ?? null);

export type ConnectionRow = {
  connection: WritingConnection;
  direction: "outgoing" | "incoming";
  otherText: string;
  otherNoteTitle: string | null;
};

const indexes = new WeakMap<
  WritingConnection[],
  Map<string | null, ConnectionRow[]>
>();
/** Counts and marker rows consume this same index, built once per immutable connection list. */
export const connectionIndex = (connections: WritingConnection[]) => {
  const cached = indexes.get(connections);
  if (cached) return cached;
  const index = new Map<string | null, ConnectionRow[]>();
  for (const connection of connections) {
    for (const direction of ["outgoing", "incoming"] as const) {
      const endpoint =
        direction === "outgoing" ? connection.source : connection.target;
      const other =
        direction === "outgoing" ? connection.target : connection.source;
      if (
        !isLocalEndpoint(connection, endpoint) ||
        endpoint.state === "missing"
      )
        continue;
      const key = endpoint.place.blockId;
      const rows = index.get(key) ?? [];
      rows.push({
        connection,
        direction,
        otherText: other.text,
        otherNoteTitle: isLocalEndpoint(connection, other) ? null : other.title,
      });
      index.set(key, rows);
    }
  }
  indexes.set(connections, index);
  return index;
};
