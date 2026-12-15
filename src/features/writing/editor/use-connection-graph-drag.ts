/**
 * One pointer lifecycle for every movable graph entity. A standalone pill is
 * a subject with one edge endpoint; a compound writing carries all its ports.
 * Presentation-specific previewing stays outside this hook.
 */

import {
  useCallback,
  useLayoutEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import type { GraphEdge } from "./connection-graph-model";
import {
  graphDragPoint,
  graphEdgesForNodes,
  type GraphDragPlan,
  type GraphDragPreview,
  type GraphDragScreenBounds,
} from "./connection-graph-drag";
import type {
  GraphPoint,
  GraphSceneEntity,
  PositionedGraphNode,
} from "./connection-graph-presentation";

type GraphDragSession = {
  pointerId: number;
  pointerType: string;
  subject: GraphSceneEntity;
  handle: HTMLButtonElement;
  start: GraphPoint;
  delta: GraphPoint;
  canvas: { width: number; height: number };
  scale: number;
  bounds: GraphDragScreenBounds;
  moved: boolean;
  live: GraphPoint;
  frame: number | undefined;
  home: GraphDragPreview;
  edges: GraphEdge[];
  entityElements: Map<string, HTMLElement>;
  edgeElements: Map<string, SVGPathElement>;
  nodeById: ReadonlyMap<string, PositionedGraphNode>;
  previewAt(live: GraphPoint): GraphDragPreview;
  pathFor(
    edge: GraphEdge,
    nodeAt: (id: string) => GraphPoint | undefined,
  ): string | null;
  onBegin(): void;
  onCommit(subject: GraphSceneEntity, live: GraphPoint): void;
  onEnd(): void;
};

export const paintGraphDragFrame = ({
  edgeElements,
  edges,
  entityElements,
  nodeById,
  pathFor,
  preview,
}: {
  edgeElements: ReadonlyMap<string, SVGPathElement>;
  edges: readonly GraphEdge[];
  entityElements: ReadonlyMap<string, HTMLElement>;
  nodeById: ReadonlyMap<string, GraphPoint>;
  pathFor(
    edge: GraphEdge,
    nodeAt: (id: string) => GraphPoint | undefined,
  ): string | null;
  preview: GraphDragPreview;
}) => {
  for (const entity of preview.entities) {
    const element = entityElements.get(entity.id);
    if (!element) continue;
    element.style.left = `${entity.x}%`;
    element.style.top = `${entity.y}%`;
  }

  const previewNodes = new Map(preview.nodes.map((node) => [node.id, node]));
  for (const edge of edges) {
    const element = edgeElements.get(edge.id);
    const path = pathFor(
      edge,
      (id) => previewNodes.get(id) ?? nodeById.get(id),
    );
    if (element && path) element.setAttribute("d", path);
  }
};

const paintSession = (session: GraphDragSession) => {
  paintGraphDragFrame({
    edgeElements: session.edgeElements,
    edges: session.edges,
    entityElements: session.entityElements,
    nodeById: session.nodeById,
    pathFor: session.pathFor,
    preview: session.previewAt(session.live),
  });
};

const restoreSession = (session: GraphDragSession) => {
  for (const entity of session.home.entities) {
    const element = session.entityElements.get(entity.id);
    if (!element) continue;
    element.style.left = `${entity.x}%`;
    element.style.top = `${entity.y}%`;
  }
  for (const edge of session.edges) {
    const element = session.edgeElements.get(edge.id);
    const path = session.pathFor(edge, (id) => session.nodeById.get(id));
    if (element && path) element.setAttribute("d", path);
  }
};

export const useConnectionGraphDrag = ({
  canvasRef,
  edgesByNodeId,
  enabled,
  nodeById,
  onBegin,
  onCommit,
  onEnd,
  pathFor,
  planFor,
  scale,
  sceneRef,
}: {
  canvasRef: RefObject<HTMLDivElement>;
  edgesByNodeId: ReadonlyMap<string, readonly GraphEdge[]>;
  enabled: boolean;
  nodeById: ReadonlyMap<string, PositionedGraphNode>;
  onBegin(): void;
  onCommit(subject: GraphSceneEntity, live: GraphPoint): void;
  onEnd(): void;
  pathFor(
    edge: GraphEdge,
    nodeAt: (id: string) => GraphPoint | undefined,
  ): string | null;
  planFor(subject: GraphSceneEntity): GraphDragPlan;
  scale(): number;
  sceneRef: RefObject<HTMLDivElement>;
}) => {
  const activeRef = useRef<GraphDragSession | null>(null);
  const suppressClickRef = useRef(false);
  const elementIndexRef = useRef({
    edges: new Map<string, SVGPathElement>(),
    entities: new Map<string, HTMLElement>(),
  });

  // DOM identity changes with the derived presentation, not with a pointer
  // gesture. Index it once after that render so even a high-degree drag does
  // constant-time element lookup at pointer-down.
  useLayoutEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const entities = new Map<string, HTMLElement>();
    scene
      .querySelectorAll<HTMLElement>("[data-graph-entity-id]")
      .forEach((element) => {
        const id = element.dataset.graphEntityId;
        if (id) entities.set(id, element);
      });
    const edges = new Map<string, SVGPathElement>();
    scene
      .querySelectorAll<SVGPathElement>("[data-edge-id]")
      .forEach((element) => {
        const id = element.dataset.edgeId;
        if (id) edges.set(id, element);
      });
    elementIndexRef.current = { edges, entities };
  }, [edgesByNodeId, nodeById, sceneRef]);

  const finish = useCallback((session: GraphDragSession) => {
    activeRef.current = null;
    if (session.frame !== undefined) window.cancelAnimationFrame(session.frame);
    if (session.moved) {
      delete session.handle.dataset.dragging;
      document.body.style.cursor = "";
      session.onEnd();
    }
  }, []);

  useLayoutEffect(
    () => () => {
      const session = activeRef.current;
      if (session) finish(session);
    },
    [finish],
  );

  const onPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    subject: GraphSceneEntity,
  ) => {
    suppressClickRef.current = false;
    if (!enabled || event.button !== 0 || activeRef.current) return;
    const canvasElement = canvasRef.current;
    const entityElement = event.currentTarget.closest<HTMLElement>(
      "[data-graph-entity-id]",
    );
    if (!canvasElement || entityElement?.dataset.graphEntityId !== subject.id)
      return;
    const rect = canvasElement.getBoundingClientRect();
    const entityRect = entityElement.getBoundingClientRect();
    const plan = planFor(subject);
    const home = plan.preview(subject);
    const entityElements = new Map<string, HTMLElement>();
    for (const point of home.entities) {
      const element =
        point.id === subject.id
          ? entityElement
          : elementIndexRef.current.entities.get(point.id);
      if (element) entityElements.set(point.id, element);
    }
    const edges = graphEdgesForNodes(
      edgesByNodeId,
      home.nodes.map((node) => node.id),
    );
    const edgeElements = new Map<string, SVGPathElement>();
    for (const edge of edges) {
      const element = elementIndexRef.current.edges.get(edge.id);
      if (element) edgeElements.set(edge.id, element);
    }
    activeRef.current = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      subject,
      handle: event.currentTarget,
      start: { x: event.clientX, y: event.clientY },
      delta: { x: 0, y: 0 },
      canvas: { width: rect.width, height: rect.height },
      scale: scale(),
      bounds: {
        center: {
          x: entityRect.left + entityRect.width / 2 - rect.left,
          y: entityRect.top + entityRect.height / 2 - rect.top,
        },
        halfSize: {
          x: entityRect.width / 2,
          y: entityRect.height / 2,
        },
      },
      moved: false,
      live: { x: subject.x, y: subject.y },
      frame: undefined,
      home,
      edges,
      entityElements,
      edgeElements,
      nodeById,
      previewAt: plan.preview,
      pathFor,
      onBegin,
      onCommit,
      onEnd,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const session = activeRef.current;
    if (!session || event.pointerId !== session.pointerId) return;
    session.delta = {
      x: event.clientX - session.start.x,
      y: event.clientY - session.start.y,
    };
    if (!session.moved) {
      const threshold = session.pointerType === "touch" ? 8 : 4;
      if (Math.hypot(session.delta.x, session.delta.y) < threshold) return;
      session.moved = true;
      session.handle.dataset.dragging = "true";
      document.body.style.cursor = "grabbing";
      session.onBegin();
    }
    session.live = graphDragPoint(
      session.subject,
      session.delta,
      session.canvas,
      session.scale,
      session.bounds,
    );
    if (session.frame === undefined) {
      session.frame = window.requestAnimationFrame(() => {
        session.frame = undefined;
        paintSession(session);
      });
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const session = activeRef.current;
    if (!session || event.pointerId !== session.pointerId) return;
    if (!session.moved) {
      finish(session);
      return;
    }
    session.live = graphDragPoint(
      session.subject,
      session.delta,
      session.canvas,
      session.scale,
      session.bounds,
    );
    paintSession(session);
    suppressClickRef.current = true;
    finish(session);
    session.onCommit(session.subject, session.live);
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const session = activeRef.current;
    if (!session || event.pointerId !== session.pointerId) return;
    if (session.moved) restoreSession(session);
    finish(session);
  };

  return {
    activeRef,
    consumeSuppressedClick: () => {
      if (!suppressClickRef.current) return false;
      suppressClickRef.current = false;
      return true;
    },
    onPointerCancel,
    onPointerDown,
    onPointerMove,
    onPointerUp,
  };
};
