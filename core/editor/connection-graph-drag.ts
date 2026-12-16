import { graphNodeId } from "@writing-system/host/contracts";
/** Pure geometry shared by every draggable graph presentation entity. */

import type { GraphEdge } from "./connection-graph-model";
import {
  groupCaptionAnchor,
  type GraphNodeOverrides,
  type GraphPoint,
  type GraphPresentation,
  type GraphSceneEntity,
  type PositionedGraphNode,
} from "./connection-graph-presentation";

export type GraphDragScreenBounds = {
  /** Entity center in canvas pixels at pointer-down. */
  center: GraphPoint;
  /** Entity half-size in screen pixels, after the camera transform. */
  halfSize: GraphPoint;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const graphDragPoint = (
  origin: GraphPoint,
  delta: GraphPoint,
  canvas: { width: number; height: number },
  scale: number,
  bounds?: GraphDragScreenBounds,
): GraphPoint => {
  if (canvas.width <= 0 || canvas.height <= 0 || scale <= 0) return origin;
  const boundedDelta = bounds
    ? {
        x: clamp(
          delta.x,
          bounds.halfSize.x - bounds.center.x,
          canvas.width - bounds.halfSize.x - bounds.center.x,
        ),
        y: clamp(
          delta.y,
          bounds.halfSize.y - bounds.center.y,
          canvas.height - bounds.halfSize.y - bounds.center.y,
        ),
      }
    : delta;
  return {
    x: origin.x + (boundedDelta.x * 100) / (canvas.width * scale),
    y: origin.y + (boundedDelta.y * 100) / (canvas.height * scale),
  };
};

export type GraphDragPreviewPoint = GraphPoint & { id: string };
export type GraphDragPreview = {
  /** Positioned DOM entities that move during this frame. */
  entities: GraphDragPreviewPoint[];
  /** Edge endpoints that move during this frame. */
  nodes: GraphDragPreviewPoint[];
};

export type GraphDragPlan = {
  preview(live: GraphPoint): GraphDragPreview;
};

/**
 * The smallest live preview for one drag. Compound nodes move as rigid bodies;
 * scattered captions follow their writing without rebuilding unrelated graph
 * entities. The complete presentation is derived once after the drop.
 */
export const createGraphDragPlanner = (
  presentation: GraphPresentation,
  overrides: GraphNodeOverrides = {},
) => {
  const writingKey = (node: {
    noteId: string;
    writingKind: "private" | "published";
  }) => graphNodeId({ kind: node.writingKind, id: node.noteId }, null);
  const nodeById = new Map(presentation.nodes.map((node) => [node.id, node]));
  const nodesByNoteId = new Map<string, PositionedGraphNode[]>();
  for (const node of presentation.nodes) {
    const writingNodes = nodesByNoteId.get(writingKey(node));
    if (writingNodes) writingNodes.push(node);
    else nodesByNoteId.set(writingKey(node), [node]);
  }
  const captionByNoteId = new Map(
    presentation.captions.map((caption) => [writingKey(caption), caption]),
  );

  return (subject: GraphSceneEntity): GraphDragPlan => {
    const members = subject.nodeIds.flatMap((id) => {
      const node = nodeById.get(id);
      return node ? [node] : [];
    });
    const dragged = subject.kind === "node" ? nodeById.get(subject.id) : null;
    const writingNodes =
      dragged && !dragged.local && dragged.blockId !== null
        ? (nodesByNoteId.get(writingKey(dragged)) ?? [])
        : [];
    const noteNode = writingNodes.find(
      (node) => node.blockId === null && !node.missing,
    );
    const ringed = writingNodes.filter((node) => node !== noteNode);
    const caption = dragged
      ? captionByNoteId.get(writingKey(dragged))
      : undefined;

    return {
      preview(live) {
        const delta = { x: live.x - subject.x, y: live.y - subject.y };
        const nodes = members.map((node) => ({
          id: node.id,
          x: node.x + delta.x,
          y: node.y + delta.y,
        }));
        const entities: GraphDragPreviewPoint[] = [
          { id: subject.id, x: live.x, y: live.y },
        ];
        if (!dragged || writingNodes.length === 0) return { entities, nodes };

        const anchor = groupCaptionAnchor(
          ringed.map((node) =>
            node.id === subject.id ? { ...node, ...live } : node,
          ),
        );
        if (caption) {
          entities.push({ id: caption.id, ...anchor });
        } else if (noteNode && !overrides[noteNode.id]) {
          nodes.push({ id: noteNode.id, ...anchor });
          entities.push({ id: noteNode.id, ...anchor });
        }
        return { entities, nodes };
      },
    };
  };
};

export const indexGraphEdges = (
  edges: readonly GraphEdge[],
): ReadonlyMap<string, readonly GraphEdge[]> => {
  const indexed = new Map<string, GraphEdge[]>();
  const append = (id: string, edge: GraphEdge) => {
    const entries = indexed.get(id);
    if (entries) entries.push(edge);
    else indexed.set(id, [edge]);
  };
  for (const edge of edges) {
    append(edge.sourceId, edge);
    if (edge.targetId !== edge.sourceId) append(edge.targetId, edge);
  }
  return indexed;
};

export const graphEdgesForNodes = (
  indexed: ReadonlyMap<string, readonly GraphEdge[]>,
  nodeIds: Iterable<string>,
): GraphEdge[] => {
  const seen = new Set<string>();
  const edges: GraphEdge[] = [];
  for (const id of nodeIds) {
    for (const edge of indexed.get(id) ?? []) {
      if (seen.has(edge.id)) continue;
      seen.add(edge.id);
      edges.push(edge);
    }
  }
  return edges;
};
