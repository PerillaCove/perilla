import {
  graphNodeId,
  graphGroupId,
  type GraphIdentityMapping,
  type WritingIdentity,
} from "@writing-system/host/contracts";
import { crossesWritings, isLocalEndpoint } from "./connection-model";
import { LABELS } from "@writing-system/host/user-facing-labels";
/**
 * The connections graph as meaning, before it becomes a picture. This pure
 * derivation owns node identity, weighted edges, and which foreign-writing
 * nodes belong together. Layout and clustering are presentation choices in
 * connection-graph-presentation.ts.
 */

import type { WritingConnection } from "./writing-types";

export type GraphNode = {
  writingKind: WritingIdentity["kind"];
  id: string;
  noteId: string;
  /**
   * Null for note-level nodes — a note as a whole, this one at the center
   * or a linked one in its cluster — and for missing targets. Whether a
   * null-blockId node navigates anywhere is the surface's call; `missing`
   * marks the ones that never do.
   */
  blockId: string | null;
  label: string;
  /** Display only; membership follows identity. */
  noteTitle: string | null;
  local: boolean;
  missing: boolean;
};

export type GraphEdge = {
  id: string;
  sourceId: string;
  targetId: string;
  cross: boolean;
  missing: boolean;
  /** How many references share this pair of headings. */
  count: number;
};

export type GraphWritingGroup = {
  writing: WritingIdentity;
  noteId: string;
  noteTitle: string;
  nodeIds: string[];
};

export type GraphModel = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  writingGroups: GraphWritingGroup[];
  layoutIdentities: GraphIdentityMapping[];
};

/**
 * The node a connection's target is drawn as — the same naming rule
 * buildGraphModel uses, so a surface can walk from a pill back to the
 * document's connections. A missing target keeps its raw id, exactly as its
 * node does.
 */
export const connectionTargetNodeId = (connection: WritingConnection): string =>
  graphNodeId(connection.target.writing, connection.target.place.blockId);

/**
 * The document's first connection behind a node. Connection lists come out
 * of extraction in document order, so "first" is the earliest place in the
 * writing this node is connected from.
 */
export const connectionForNode = (
  connections: WritingConnection[],
  nodeId: string,
): WritingConnection | null =>
  connections.find(
    (connection) => connectionTargetNodeId(connection) === nodeId,
  ) ?? null;

/** A live node and its edge partners — stale or null ids hold nothing. */
export const neighborhoodOf = (
  edges: Pick<GraphEdge, "sourceId" | "targetId">[],
  nodeId: string | null,
): Set<string> | null => {
  if (!nodeId) return null;
  const ids = new Set<string>();
  for (const edge of edges) {
    if (edge.sourceId === nodeId) {
      ids.add(nodeId);
      ids.add(edge.targetId);
    }
    if (edge.targetId === nodeId) {
      ids.add(nodeId);
      ids.add(edge.sourceId);
    }
  }
  return ids.size > 0 ? ids : null;
};

export const buildGraphModel = (
  connections: WritingConnection[],
): GraphModel => {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const writings = new Map<string, WritingIdentity>();
  const layoutIdentities = new Map<string, GraphIdentityMapping>();

  const upsertNode = (node: GraphNode) => {
    const existing = nodes.get(node.id);
    if (existing) return existing;
    nodes.set(node.id, node);
    return node;
  };

  for (const connection of connections) {
    const sourceId = graphNodeId(
      connection.source.writing,
      connection.source.place.blockId,
    );
    const targetId = connectionTargetNodeId(connection);
    for (const endpoint of [connection.source, connection.target]) {
      const id = graphNodeId(endpoint.writing, endpoint.place.blockId);
      writings.set(id, endpoint.writing);
      layoutIdentities.set(id, {
        source: id,
        target: id,
        legacy: endpoint.place.blockId ?? `note:${endpoint.writing.id}`,
      });
    }
    upsertNode({
      id: sourceId,
      noteId: connection.source.writing.id,
      writingKind: connection.source.writing.kind,
      blockId: connection.source.place.blockId,
      label: connection.source.text,
      noteTitle: connection.source.title,
      local: isLocalEndpoint(connection, connection.source),
      missing: connection.source.state === "missing",
    });
    upsertNode({
      id: targetId,
      noteId: connection.target.writing.id,
      writingKind: connection.target.writing.kind,
      blockId:
        connection.target.state === "missing"
          ? null
          : connection.target.place.blockId,
      label: connection.target.text,
      noteTitle: connection.target.title,
      local: isLocalEndpoint(connection, connection.target),
      missing: connection.target.state === "missing",
    });

    const edgeId = JSON.stringify([sourceId, targetId]);
    const edge = edges.get(edgeId);
    if (edge) {
      edge.count += 1;
      edge.cross = edge.cross || crossesWritings(connection);
      edge.missing = edge.missing || connection.target.state === "missing";
    } else {
      edges.set(edgeId, {
        id: edgeId,
        sourceId,
        targetId,
        cross: crossesWritings(connection),
        missing: connection.target.state === "missing",
        count: 1,
      });
    }
  }

  const all = Array.from(nodes.values());
  const writingGroupsById = new Map<string, GraphWritingGroup>();
  for (const node of all.filter((entry) => !entry.local)) {
    const writing = writings.get(node.id)!;
    const groupId = graphNodeId(writing, null);
    const group = writingGroupsById.get(groupId);
    if (group) group.nodeIds.push(node.id);
    else {
      writingGroupsById.set(groupId, {
        writing,
        noteId: node.noteId,
        noteTitle: node.noteTitle ?? LABELS.graphMissing,
        nodeIds: [node.id],
      });
    }
  }

  for (const group of writingGroupsById.values()) {
    for (const kind of ["cluster", "caption"] as const) {
      const id = graphGroupId(group.writing, kind);
      layoutIdentities.set(id, {
        source: id,
        target: id,
        legacy: `${kind}:${group.noteId}`,
      });
    }
  }
  return {
    layoutIdentities: [...layoutIdentities.values()],
    nodes: all,
    edges: Array.from(edges.values()),
    writingGroups: Array.from(writingGroupsById.values()),
  };
};
