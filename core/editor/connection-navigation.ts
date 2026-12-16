import {
  connectionPath,
  connectionAnchor,
  isLocalEndpoint,
} from "./connection-model";
import { connectionForNode, type GraphNode } from "./connection-graph-model";
import type { WritingConnection } from "./writing-types";

import {
  headingDestination,
  type WritingDestination,
} from "../writing-position";

/** Graph exploration reveals a place here; only following a connection leaves. */
export function graphDestination(
  node: GraphNode,
  connections: WritingConnection[],
): WritingDestination | null {
  if (node.local && !node.missing) return headingDestination(node.blockId);
  const connection = connectionForNode(connections, node.id);
  return connection && isLocalEndpoint(connection, connection.source)
    ? sourceDestination(connection)
    : null;
}

export const sourceDestination = (
  connection: WritingConnection,
): WritingDestination => {
  const path = connectionPath(connection);
  const anchor = connectionAnchor(connection);
  const fallbackBlockId = connection.source.place.blockId;
  if (connection.occurrence.kind !== "inline")
    return headingDestination(fallbackBlockId);
  if (connection.referenceId)
    return {
      kind: "reference",
      referenceId: connection.referenceId,
      fallbackBlockId,
    };
  if (anchor) return { kind: "anchor", anchor, fallbackBlockId };
  if (path.length)
    return {
      kind: "path",
      path: [...path],
      origin: connection.origin,
      fallbackBlockId,
    };
  return headingDestination(fallbackBlockId);
};
