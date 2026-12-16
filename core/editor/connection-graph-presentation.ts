import { graphGroupId, remapGraphLayout } from "@writing-system/host/contracts";
/**
 * Deterministic ways of looking at one semantic connections graph. The model
 * owns which nodes belong together; this module decides whether those groups
 * become compound nodes or remain independent pills, and positions every
 * visual entity without a DOM.
 */

import type { GraphModel, GraphNode } from "./connection-graph-model";

export type GraphPoint = { x: number; y: number };
export type PositionedGraphNode = GraphNode & GraphPoint;

export type GraphCaption = GraphPoint & {
  writingKind: GraphNode["writingKind"];
  id: string;
  noteId: string;
  noteTitle: string;
};

export type GraphCluster = GraphPoint & {
  id: string;
  noteId: string;
  noteTitle: string;
  /** Connection nodes presented as ports around this writing. */
  nodeIds: string[];
};

export type GraphSceneEntity = GraphPoint & {
  id: string;
  kind: "caption" | "cluster" | "node";
  /** Edge endpoints carried when this entity moves. */
  nodeIds: string[];
};

export type GraphPresentation = {
  overrides: GraphNodeOverrides;
  nodes: PositionedGraphNode[];
  captions: GraphCaption[];
  clusters: GraphCluster[];
  entities: GraphSceneEntity[];
  /** Every persisted position that remains meaningful in either mode. */
  overrideIds: ReadonlySet<string>;
};

export type GraphPresentationMode = "clustered" | "scattered";
export const DEFAULT_GRAPH_PRESENTATION: GraphPresentationMode = "clustered";

/** Where a writer has dragged a standalone node or compound writing. */
export type { GraphLayout as GraphNodeOverrides } from "@writing-system/host/contracts";
import type { GraphLayout as GraphNodeOverrides } from "@writing-system/host/contracts";

export type GraphView = { scale: number; x: number; y: number };

export const GRAPH_MIN_SCALE = 0.35;
export const GRAPH_MAX_SCALE = 3;
export const GRAPH_CLUSTER_RADIUS = 44;

const CENTER = 50;
const SELF_RX = 24;
const SELF_RY = 21;
const FOREIGN_RX = 41;
const FOREIGN_RY = 37;
const NODE_HALF_WIDTH = 66;
const NODE_HALF_HEIGHT = 20;
const FIT_PADDING = 6;

const clamp = (value: number) => Math.min(92, Math.max(8, value));

const place = (point: GraphPoint, angle: number, rx: number, ry: number) => {
  point.x = clamp(CENTER + Math.cos(angle) * rx);
  point.y = clamp(CENTER + Math.sin(angle) * ry);
};

/** The label underneath a gathered writing, or above it at the bottom edge. */
export const groupCaptionAnchor = (pills: GraphPoint[]): GraphPoint => {
  const meanX = pills.reduce((sum, pill) => sum + pill.x, 0) / pills.length;
  const meanY = pills.reduce((sum, pill) => sum + pill.y, 0) / pills.length;
  return { x: meanX, y: meanY > 76 ? meanY - 7 : meanY + 7 };
};

/** Keeps a world point under the cursor while changing camera scale. */
export const zoomViewAt = (
  view: GraphView,
  pointX: number,
  pointY: number,
  factor: number,
): GraphView => {
  // Auto-fit may need a wider view than the manual interaction floor. Keep
  // that derived scale stable when the first wheel gesture asks for less,
  // while still allowing a gradual zoom back into the normal range.
  const minimumScale = Math.min(GRAPH_MIN_SCALE, view.scale);
  const scale = Math.min(
    GRAPH_MAX_SCALE,
    Math.max(minimumScale, view.scale * factor),
  );
  const ratio = scale / view.scale;
  return {
    scale,
    x: pointX - (pointX - view.x) * ratio,
    y: pointY - (pointY - view.y) * ratio,
  };
};

/** Auto-fit fixed-pixel graph entities inside a percentage-positioned scene. */
export const fitViewFor = (
  points: GraphPoint[],
  width: number,
  height: number,
): GraphView => {
  if (points.length === 0 || width <= 0 || height <= 0) {
    return { scale: 1, x: 0, y: 0 };
  }
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    const x = (point.x / 100) * width;
    const y = (point.y / 100) * height;
    minX = Math.min(minX, x - NODE_HALF_WIDTH);
    maxX = Math.max(maxX, x + NODE_HALF_WIDTH);
    minY = Math.min(minY, y - NODE_HALF_HEIGHT);
    maxY = Math.max(maxY, y + NODE_HALF_HEIGHT);
  }
  const scale = Math.min(
    1,
    (width - FIT_PADDING * 2) / Math.max(maxX - minX, 1),
    (height - FIT_PADDING * 2) / Math.max(maxY - minY, 1),
  );
  return {
    scale,
    x: (width / 2 - (minX + maxX) / 2) * scale,
    y: (height / 2 - (minY + maxY) / 2) * scale,
  };
};

/** Place compound-node ports on a fixed-pixel arc facing the graph center. */
export const positionClusterNodes = (
  presentation: Pick<GraphPresentation, "clusters" | "nodes">,
  width: number,
  height: number,
): PositionedGraphNode[] => {
  if (presentation.clusters.length === 0) return presentation.nodes;
  const canvasWidth = width > 0 ? width : 400;
  const canvasHeight = height > 0 ? height : 400;
  const positioned = new Map(
    presentation.nodes.map((node) => [node.id, { ...node }]),
  );

  for (const cluster of presentation.clusters) {
    const inwardAngle = Math.atan2(
      ((CENTER - cluster.y) / 100) * canvasHeight,
      ((CENTER - cluster.x) / 100) * canvasWidth,
    );
    const count = cluster.nodeIds.length;
    const spread =
      count < 2 ? 0 : Math.min((Math.PI * 3) / 4, ((count - 1) * Math.PI) / 3);
    cluster.nodeIds.forEach((id, index) => {
      const node = positioned.get(id);
      if (!node) return;
      const angle =
        inwardAngle - spread / 2 + (index / Math.max(count - 1, 1)) * spread;
      node.x =
        cluster.x +
        (Math.cos(angle) * GRAPH_CLUSTER_RADIUS * 100) / canvasWidth;
      node.y =
        cluster.y +
        (Math.sin(angle) * GRAPH_CLUSTER_RADIUS * 100) / canvasHeight;
    });
  }

  return presentation.nodes.map((node) => positioned.get(node.id) ?? node);
};

export const buildGraphPresentation = (
  model: GraphModel,
  {
    height = 400,
    mode = DEFAULT_GRAPH_PRESENTATION,
    overrides = {},
    width = 400,
  }: {
    height?: number;
    mode?: GraphPresentationMode;
    overrides?: GraphNodeOverrides;
    width?: number;
  } = {},
): GraphPresentation => {
  const positions = remapGraphLayout(overrides, model.layoutIdentities);
  const nodes = new Map<string, PositionedGraphNode>(
    model.nodes.map((node) => [node.id, { ...node, x: CENTER, y: CENTER }]),
  );
  const applyOverride = (point: GraphPoint & { id: string }) => {
    const override = positions[point.id];
    if (!override) return;
    Object.assign(point, override);
  };

  const selfNodes = Array.from(nodes.values()).filter((node) => node.local);
  const root = selfNodes.find((node) => node.blockId === null && !node.missing);
  const selfRing = root ? selfNodes.filter((node) => node !== root) : selfNodes;
  if (root) applyOverride(root);
  if (selfRing.length === 1 && !root) {
    applyOverride(selfRing[0]);
  } else {
    selfRing.forEach((node, index) => {
      place(
        node,
        -Math.PI / 2 + (index / Math.max(selfRing.length, 1)) * Math.PI * 2,
        SELF_RX,
        SELF_RY,
      );
      applyOverride(node);
    });
  }

  const captions: GraphCaption[] = [];
  const clusters: GraphCluster[] = [];
  const compoundIds = new Set<string>();
  const overrideIds = new Set(model.nodes.map((node) => node.id));

  model.writingGroups.forEach((group, groupIndex) => {
    const groupNodes = group.nodeIds.flatMap((id) => {
      const node = nodes.get(id);
      return node ? [node] : [];
    });
    const centerAngle =
      -Math.PI / 2 +
      (groupIndex / Math.max(model.writingGroups.length, 1)) * Math.PI * 2;
    const noteNode = groupNodes.find(
      (node) => node.blockId === null && !node.missing,
    );
    const ringed = groupNodes.filter((node) => node !== noteNode);
    const sectionNodes = ringed.filter(
      (node) => node.blockId !== null && !node.missing,
    );
    const hasMultipleLiveNodes = sectionNodes.length + (noteNode ? 1 : 0) >= 2;
    const compoundId = graphGroupId(group.writing, "cluster");
    if (hasMultipleLiveNodes) overrideIds.add(compoundId);

    if (mode === "clustered" && hasMultipleLiveNodes) {
      const cluster: GraphCluster = {
        id: compoundId,
        noteId: group.noteId,
        noteTitle: group.noteTitle,
        nodeIds: group.nodeIds,
        x: CENTER,
        y: CENTER,
      };
      place(cluster, centerAngle, FOREIGN_RX, FOREIGN_RY);
      applyOverride(cluster);
      for (const node of groupNodes) {
        node.x = cluster.x;
        node.y = cluster.y;
        compoundIds.add(node.id);
      }
      clusters.push(cluster);
      return;
    }

    if (noteNode && ringed.length === 0) {
      place(noteNode, centerAngle, FOREIGN_RX, FOREIGN_RY);
      applyOverride(noteNode);
      return;
    }
    const step = Math.min(0.42, 1.6 / ringed.length);
    ringed.forEach((node, index) => {
      place(
        node,
        centerAngle + (index - (ringed.length - 1) / 2) * step,
        FOREIGN_RX,
        FOREIGN_RY,
      );
      applyOverride(node);
    });
    const anchor = groupCaptionAnchor(ringed);
    if (noteNode) {
      Object.assign(noteNode, anchor);
      applyOverride(noteNode);
      return;
    }
    if (ringed.length < 2) return;
    captions.push({
      id: graphGroupId(group.writing, "caption"),
      writingKind: group.writing.kind,
      noteId: group.noteId,
      noteTitle: group.noteTitle,
      ...anchor,
    });
  });

  const baseNodes = Array.from(nodes.values());
  const positionedNodes = positionClusterNodes(
    { nodes: baseNodes, clusters },
    width,
    height,
  );
  const entities: GraphSceneEntity[] = [
    ...clusters.map((cluster) => ({
      id: cluster.id,
      kind: "cluster" as const,
      nodeIds: cluster.nodeIds,
      x: cluster.x,
      y: cluster.y,
    })),
    ...positionedNodes
      .filter((node) => !compoundIds.has(node.id))
      .map((node) => ({
        id: node.id,
        kind: "node" as const,
        nodeIds: [node.id],
        x: node.x,
        y: node.y,
      })),
    ...captions.map((caption) => ({
      id: caption.id,
      kind: "caption" as const,
      nodeIds: [],
      x: caption.x,
      y: caption.y,
    })),
  ];

  return {
    overrides: positions,
    nodes: positionedNodes,
    captions,
    clusters,
    entities,
    overrideIds,
  };
};
