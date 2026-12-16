/**
 * The connections graph shared by the editor and public reader. The semantic
 * model and chosen presentation are pure modules; this component composes
 * their rendered nodes, shared drag controller, camera, and hover emphasis.
 * Graph keyframes and the canvas wash live in writing.css so every surface
 * animates identically.
 */

import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import type { WritingConnection } from "./writing-types";
import {
  buildGraphModel,
  type GraphEdge,
  type GraphNode,
  neighborhoodOf,
} from "./connection-graph-model";
import {
  buildGraphPresentation,
  DEFAULT_GRAPH_PRESENTATION,
  fitViewFor,
  zoomViewAt,
  type GraphNodeOverrides,
  type GraphPresentationMode,
  type GraphView,
} from "./connection-graph-presentation";
import {
  createGraphDragPlanner,
  indexGraphEdges,
} from "./connection-graph-drag";
import { ConnectionGraphCluster } from "./ConnectionGraphCluster";
import { EMPTY_OVERRIDES, pruneGraphLayout } from "./connection-graph-layout";
import { LABELS } from "@writing-system/host/user-facing-labels";
import { useDismissOnOutside } from "./use-dismiss-on-outside";
import { useConnectionGraphDrag } from "./use-connection-graph-drag";
import { clipLine } from "./writing-search";

// A pill shows ~20 characters before its CSS truncation; the string itself
// stops just past that, because find-in-page reads what the CSS clips
// (writing-search.ts → clipLine). The title attribute keeps the whole name.
const GRAPH_LABEL_MAX = 24;

export type { GraphNode } from "./connection-graph-model";

/**
 * A quadratic curve bowed toward the center, so edges radiate organically
 * instead of criss-crossing as chords. Cross-note edges bow harder — they
 * travel between rings and read best as arcs through the middle ground.
 * Endpoints come in bare so a live chip drag can redraw an edge from the
 * pointer's position without touching the model.
 */
const pathBetween = (
  source: { x: number; y: number },
  target: { x: number; y: number },
  cross: boolean,
) => {
  const midX = (source.x + target.x) / 2;
  const midY = (source.y + target.y) / 2;
  const pull = cross ? 0.34 : 0.2;
  const controlX = midX + (50 - midX) * pull;
  const controlY = midY + (50 - midY) * pull;
  return `M ${source.x} ${source.y} Q ${controlX} ${controlY} ${target.x} ${target.y}`;
};

const edgePath = (
  edge: GraphEdge,
  nodeAt: (id: string) => { x: number; y: number } | undefined,
) => {
  const source = nodeAt(edge.sourceId);
  const target = nodeAt(edge.targetId);
  if (!source || !target) return null;
  return pathBetween(source, target, edge.cross);
};

const nodeVariant = (node: GraphNode) => {
  if (node.missing) return "nl-graph-surface-danger text-nl-danger";
  // A linked note as a whole: the note's own pill, naming its cluster. A
  // solid hairline where headings are dashed — the note itself, not a place
  // inside it.
  if (!node.local && node.blockId === null)
    return "font-semibold text-nl-ink hover:text-nl-connection-ink";
  if (!node.local)
    return "border-dashed text-nl-ink-2 hover:text-nl-connection-ink";
  if (node.blockId === null) return "nl-graph-surface-accent";
  return "nl-graph-surface-accent-soft";
};

const LegendDot = ({
  swatch,
  children,
}: {
  swatch: string;
  children: ReactNode;
}) => (
  <span className="inline-flex items-center gap-[5px]">
    <span className={`h-2 w-2 rounded-full ${swatch}`} />
    {children}
  </span>
);

// Memoized because it redraws hundreds of SVG nodes from its props alone:
// with stable props, an editor keystroke must not repaint the graph.
export const ConnectionGraph = memo(function ConnectionGraph({
  connections,
  onSelectNode,
  onExpand,
  onCollapse,
  overrides = EMPTY_OVERRIDES,
  onOverridesChange,
  onDragActiveChange,
  onReset,
  resetVersion = 0,
  emphasizedNodeId = null,
  presentation: presentationMode = DEFAULT_GRAPH_PRESENTATION,
}: {
  connections: WritingConnection[];
  onSelectNode(node: GraphNode): void;
  /** Renders the expand control; the surface owns the overlay. */
  onExpand?(): void;
  /** Desktop panel visibility; omitted in the expanded overlay. */
  onCollapse?(): void;
  /** Dragged pill positions; chips drag only when the setter is wired. */
  overrides?: GraphNodeOverrides;
  onOverridesChange?(next: GraphNodeOverrides): void;
  onDragActiveChange?(active: boolean): void;
  onReset?(): void;
  resetVersion?: number;
  /** A node held from outside — the pointer resting on the prose inline a
   *  connection derives from. Lights the same neighborhood a pill hover
   *  does; the pointer on the canvas wins while both apply. */
  emphasizedNodeId?: string | null;
  /** The same semantic graph can gather foreign writings or spill them out. */
  presentation?: GraphPresentationMode;
}) {
  const model = useMemo(() => buildGraphModel(connections), [connections]);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const graph = useMemo(
    () =>
      buildGraphPresentation(model, {
        height: canvasSize.height,
        mode: presentationMode,
        overrides,
        width: canvasSize.width,
      }),
    [canvasSize, model, overrides, presentationMode],
  );
  const nodeById = useMemo(
    () => new Map(graph.nodes.map((node) => [node.id, node])),
    [graph.nodes],
  );
  const edgesByNodeId = useMemo(
    () => indexGraphEdges(model.edges),
    [model.edges],
  );
  const planGraphDrag = useMemo(
    () => createGraphDragPlanner(graph, graph.overrides),
    [graph],
  );
  const clusterByNodeId = useMemo(
    () =>
      new Map(
        graph.clusters.flatMap((cluster) =>
          cluster.nodeIds.map((id) => [id, cluster] as const),
        ),
      ),
    [graph.clusters],
  );
  const entityById = useMemo(
    () => new Map(graph.entities.map((entity) => [entity.id, entity])),
    [graph.entities],
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [expandedClusterId, setExpandedClusterId] = useState<string | null>(
    null,
  );
  const activeId = hoveredId ?? emphasizedNodeId;
  const neighborhood = useMemo(
    () => neighborhoodOf(model.edges, activeId),
    [activeId, model.edges],
  );

  // Nodes, not groups: a linked note's cluster carries no caption group.
  const hasForeign = model.nodes.some((node) => !node.local);
  const hasMissing = model.nodes.some((node) => node.missing);

  // ── The camera ──
  // Until the writer touches it, the view auto-fits so no pill is clipped by
  // the panel edge, and re-fits as the panel is resized. A wheel or a drag
  // takes manual control (Figma-style); double-clicking the canvas hands it
  // back to the auto-fit.
  const [interacted, setInteracted] = useState(false);
  const [manualView, setManualView] = useState<GraphView>({
    scale: 1,
    x: 0,
    y: 0,
  });
  const fittedView = useMemo(
    () =>
      canvasSize.width > 0
        ? fitViewFor(
            [...graph.nodes, ...graph.captions, ...graph.clusters],
            canvasSize.width,
            canvasSize.height,
          )
        : { scale: 1, x: 0, y: 0 },
    [canvasSize, graph.captions, graph.clusters, graph.nodes],
  );
  const view = interacted ? manualView : fittedView;
  // The live camera. Renders move it only between gestures: mid-gesture the
  // pointer owns it, and a hover re-render must not snap the scene back to
  // the last committed position.
  const viewRef = useRef(view);
  const gestureRef = useRef(false);
  if (!gestureRef.current) viewRef.current = view;

  // Pan and zoom paint imperatively: with hundreds of pills and edges, a
  // camera move must not re-render the scene per pointer event, so gestures
  // write the transform directly and commit to state once, when they end.
  // Promote only while the camera is moving. A permanent transform layer
  // leaves the browser scaling one cached bitmap after wheel zoom, which
  // makes settled pill text soft instead of rerasterizing it at the new size.
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const beginCameraPaint = () => {
    sceneRef.current?.style.setProperty("will-change", "transform");
  };
  const endCameraPaint = () => {
    sceneRef.current?.style.removeProperty("will-change");
  };
  const settleNodeScale = () => {
    const scene = sceneRef.current;
    if (!scene) return;
    const scale = viewRef.current.scale;
    scene.style.setProperty("--nl-graph-node-scale", String(scale));
    scene.style.setProperty("--nl-graph-node-inverse-scale", String(1 / scale));
  };
  const applyView = () => {
    const scene = sceneRef.current;
    if (!scene) return;
    const { x, y, scale } = viewRef.current;
    scene.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  };
  useLayoutEffect(() => {
    applyView();
    settleNodeScale();
  });
  const wheelCommitRef = useRef<number | undefined>(undefined);

  const graphDrag = useConnectionGraphDrag({
    canvasRef,
    edgesByNodeId,
    enabled: Boolean(onOverridesChange),
    nodeById,
    onBegin: () => {
      gestureRef.current = true;
      onDragActiveChange?.(true);
      // A derived camera would refit under the pointer after the drop. A
      // deliberate placement takes manual control at the current view.
      if (!interacted) {
        setManualView(viewRef.current);
        setInteracted(true);
      }
    },
    onCommit: (subject, live) => {
      onOverridesChange?.(
        pruneGraphLayout(
          { ...graph.overrides, [subject.id]: live },
          graph.overrideIds,
        ),
      );
    },
    onEnd: () => {
      gestureRef.current = false;
      onDragActiveChange?.(false);
    },
    pathFor: edgePath,
    planFor: planGraphDrag,
    scale: () => viewRef.current.scale,
    sceneRef,
  });
  const graphDragRef = graphDrag.activeRef;

  const hasGraph = connections.length > 0;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setCanvasSize({ width: rect.width, height: rect.height });
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [hasGraph]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Native and non-passive: React's synthetic wheel listener is passive,
    // and zooming must stop the page from scrolling instead.
    const onWheel = (event: WheelEvent) => {
      // Not under a chip drag: the drag captured the scale it converts
      // pointer pixels with, and a zoom would silently stale it.
      if (graphDragRef.current) return;
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const pointX = event.clientX - rect.left - rect.width / 2;
      const pointY = event.clientY - rect.top - rect.height / 2;
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0022));
      gestureRef.current = true;
      beginCameraPaint();
      viewRef.current = zoomViewAt(viewRef.current, pointX, pointY, factor);
      applyView();
      // One commit per zoom gesture, when the wheel goes quiet.
      window.clearTimeout(wheelCommitRef.current);
      wheelCommitRef.current = window.setTimeout(() => {
        setManualView(viewRef.current);
        setInteracted(true);
        gestureRef.current = false;
        settleNodeScale();
        endCameraPaint();
      }, 200);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", onWheel);
      window.clearTimeout(wheelCommitRef.current);
    };
  }, [graphDragRef, hasGraph]);

  const onCanvasPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || graphDragRef.current) return;
    if (event.target instanceof Element && event.target.closest("button"))
      return;
    setExpandedClusterId(null);
    setHoveredId(null);
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY };
    const base = viewRef.current;
    let moved = false;
    const onMove = (move: globalThis.PointerEvent) => {
      moved = true;
      gestureRef.current = true;
      beginCameraPaint();
      viewRef.current = {
        ...base,
        x: base.x + move.clientX - start.x,
        y: base.y + move.clientY - start.y,
      };
      applyView();
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (moved) {
        setManualView(viewRef.current);
        setInteracted(true);
      }
      gestureRef.current = false;
      settleNodeScale();
      endCameraPaint();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const resetCamera = () => {
    window.clearTimeout(wheelCommitRef.current);
    gestureRef.current = false;
    settleNodeScale();
    endCameraPaint();
    setExpandedClusterId(null);
    setHoveredId(null);
    setInteracted(false);
  };
  useEffect(resetCamera, [resetVersion]);
  const resetGraph = () => {
    resetCamera();
    if (onReset) onReset();
    else onOverridesChange?.(EMPTY_OVERRIDES);
  };
  const onCanvasDoubleClick = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("button"))
      return;
    resetGraph();
  };

  const controls = (
    <div className="absolute right-2 top-2 flex items-center gap-1 opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 group-hover/graph:opacity-100 focus-within:opacity-100">
      {onOverridesChange && hasGraph ? (
        <button
          aria-label={LABELS.resetGraph}
          className="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection"
          onClick={resetGraph}
          title={LABELS.resetGraph}
          type="button"
        >
          <svg
            aria-hidden="true"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 10a8 8 0 1 1 1.8 7.3M4 4v6h6" />
          </svg>
        </button>
      ) : null}
      {onExpand && hasGraph ? (
        <button
          aria-label={LABELS.expandGraph}
          className="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection"
          onClick={onExpand}
          title={LABELS.expandGraph}
          type="button"
        >
          <i
            aria-hidden="true"
            className="fa-solid fa-up-right-and-down-left-from-center fa-sm"
          />
        </button>
      ) : null}
      {onCollapse ? (
        <button
          aria-expanded={true}
          aria-label={LABELS.hideConnections}
          className="hidden h-[26px] w-[26px] items-center justify-center rounded-[7px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection lg:flex"
          onClick={onCollapse}
          title={LABELS.hideConnections}
          type="button"
        >
          <i aria-hidden="true" className="fa-solid fa-chevron-right" />
        </button>
      ) : null}
    </div>
  );

  if (connections.length === 0) {
    return (
      <div className="nl-graph group/graph relative flex min-h-[200px] flex-1 flex-col items-center justify-center gap-2 px-6 text-center lg:min-h-[300px]">
        {controls}
        <span className="text-base text-nl-ink-3">⟂</span>
        <p className="text-xs leading-normal text-nl-ink-3">
          {LABELS.connectHint}
        </p>
      </div>
    );
  }

  return (
    <div className="nl-graph flex min-h-0 flex-1 flex-col gap-2.5">
      <div
        ref={canvasRef}
        className="group/graph relative min-h-[200px] flex-1 cursor-grab overflow-hidden active:cursor-grabbing lg:min-h-[300px]"
        onDoubleClick={onCanvasDoubleClick}
        onPointerDown={onCanvasPointerDown}
      >
        {/* The camera: its transform is written by applyView, never by JSX,
            so a mid-gesture re-render cannot snap it back. Camera gestures
            temporarily promote the scene; releasing that layer afterward
            lets transformed text settle sharply. */}
        <div className="absolute inset-0" ref={sceneRef}>
          <svg
            className="absolute inset-0 h-full w-full overflow-visible"
            viewBox="0 0 100 100"
            aria-hidden="true"
            preserveAspectRatio="none"
          >
            {model.edges.map((edge) => {
              const path = edgePath(edge, (id) => nodeById.get(id));
              if (!path) return null;
              const active =
                !neighborhood ||
                (neighborhood.has(edge.sourceId) &&
                  neighborhood.has(edge.targetId) &&
                  (edge.sourceId === activeId || edge.targetId === activeId));
              return (
                <path
                  key={edge.id}
                  className="nl-graph-edge transition-opacity duration-200"
                  d={path}
                  data-active={Boolean(neighborhood && active) || undefined}
                  data-cross={edge.cross || undefined}
                  data-edge-id={edge.id}
                  fill="none"
                  stroke={
                    edge.missing ? "var(--nl-danger)" : "var(--nl-connection)"
                  }
                  strokeDasharray={
                    edge.missing ? "2 3" : edge.cross ? "5 4" : undefined
                  }
                  strokeLinecap="round"
                  strokeWidth={Math.min(1.5 + (edge.count - 1) * 0.75, 3)}
                  opacity={
                    neighborhood
                      ? active
                        ? 0.9
                        : 0.12
                      : edge.cross
                        ? 0.45
                        : 0.55
                  }
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>

          {graph.captions.map((group) => (
            <span
              key={group.id}
              className="nl-graph-camera-label pointer-events-none absolute max-w-[130px] truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-nl-ink-3"
              data-graph-entity-id={group.id}
              data-group-id={group.noteId}
              style={{ left: `${group.x}%`, top: `${group.y}%` }}
              title={group.noteTitle}
            >
              {clipLine(group.noteTitle, GRAPH_LABEL_MAX)}
            </span>
          ))}

          {graph.clusters.map((cluster, index) => (
            <ConnectionGraphCluster
              activeId={activeId}
              canvasSize={canvasSize}
              cluster={cluster}
              draggable={Boolean(onOverridesChange)}
              expanded={expandedClusterId === cluster.id}
              index={index}
              key={cluster.id}
              neighborhood={neighborhood}
              nodeById={nodeById}
              onHoldNode={(id) => {
                if (!gestureRef.current) setHoveredId(id);
              }}
              onPointerCancel={graphDrag.onPointerCancel}
              onPointerDown={(event) =>
                graphDrag.onPointerDown(event, entityById.get(cluster.id)!)
              }
              onPointerMove={graphDrag.onPointerMove}
              onPointerUp={graphDrag.onPointerUp}
              onReleaseNode={() => {
                if (!gestureRef.current) setHoveredId(null);
              }}
              onSelectNode={onSelectNode}
              onToggle={() => {
                if (graphDrag.consumeSuppressedClick()) return;
                setExpandedClusterId((current) =>
                  current === cluster.id ? null : cluster.id,
                );
              }}
            />
          ))}

          {graph.nodes
            .filter((node) => !clusterByNodeId.has(node.id))
            .map((node, index) => (
              <button
                key={node.id}
                className={`nl-graph-node nl-graph-surface nl-graph-surface-action absolute max-w-[124px] truncate rounded-full border px-[11px] py-[5px] text-[11px] font-semibold shadow-nl transition-[opacity,background-color,border-color,color,box-shadow] duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection ${
                  // The open hand says "movable"; the closed one takes over
                  // for the press and the drag. touch-none is load-bearing: a
                  // finger on a chip must drag the chip, never scroll the
                  // page. The lifted shadow rides the existing transition.
                  onOverridesChange
                    ? "cursor-grab touch-none active:cursor-grabbing data-[dragging]:z-10 data-[dragging]:cursor-grabbing data-[dragging]:shadow-nl-float"
                    : ""
                } ${nodeVariant(
                  node,
                )} ${neighborhood && !neighborhood.has(node.id) ? "opacity-30" : ""}`}
                data-node-id={node.id}
                data-graph-block-id={node.blockId ?? ""}
                data-graph-entity-id={node.id}
                onClick={() => {
                  // A press that travelled was a drag; its release is not a
                  // request to open the node.
                  if (graphDrag.consumeSuppressedClick()) return;
                  onSelectNode(node);
                }}
                // Not while panning: a drag across pills would re-render the
                // scene per crossing for a neighborhood nobody is reading.
                onMouseEnter={() => {
                  if (!gestureRef.current) setHoveredId(node.id);
                }}
                onMouseLeave={() => {
                  if (!gestureRef.current) setHoveredId(null);
                }}
                onBlur={() => setHoveredId(null)}
                onFocus={() => setHoveredId(node.id)}
                onPointerCancel={graphDrag.onPointerCancel}
                onLostPointerCapture={graphDrag.onPointerCancel}
                onPointerDown={(event) =>
                  graphDrag.onPointerDown(event, entityById.get(node.id)!)
                }
                onPointerMove={graphDrag.onPointerMove}
                onPointerUp={graphDrag.onPointerUp}
                style={{
                  left: `${node.x}%`,
                  top: `${node.y}%`,
                  animationDelay: `${Math.min(index * 35, 350)}ms`,
                }}
                title={
                  // A note-level pill's label already is the note's name — and a
                  // foreign one stands there only because a link made the whole
                  // note a target, which is worth saying where the list says it.
                  node.noteTitle
                    ? node.blockId
                      ? `${node.noteTitle} — ${node.label}`
                      : `${node.label} · ${LABELS.linkDerived}`
                    : node.label
                }
                type="button"
              >
                {clipLine(node.label, GRAPH_LABEL_MAX)}
              </button>
            ))}
        </div>

        {controls}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-3.5 px-4 pb-4 text-[11px] text-nl-ink-3">
        <LegendDot swatch="bg-nl-connection">{LABELS.graphSelf}</LegendDot>
        {hasForeign ? (
          <LegendDot swatch="border border-dashed border-nl-ink-3 bg-nl-panel">
            {LABELS.graphOthers}
          </LegendDot>
        ) : null}
        {hasMissing ? (
          <LegendDot swatch="bg-nl-danger">{LABELS.graphMissing}</LegendDot>
        ) : null}
      </div>
    </div>
  );
});

/**
 * The graph, given room: a light-dismissable overlay both surfaces can open
 * from the panel's expand control. Same component, same data — only space.
 */
export const ConnectionGraphOverlay = ({
  connections,
  onSelectNode,
  onClose,
  overrides,
  onOverridesChange,
  onDragActiveChange,
  onReset,
  resetVersion = 0,
  presentation,
}: {
  connections: WritingConnection[];
  onSelectNode(node: GraphNode): void;
  onClose(): void;
  overrides?: GraphNodeOverrides;
  onOverridesChange?(next: GraphNodeOverrides): void;
  onDragActiveChange?(active: boolean): void;
  onReset?(): void;
  resetVersion?: number;
  presentation?: GraphPresentationMode;
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  useDismissOnOutside(true, onClose, [panelRef]);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-3 sm:p-6">
      <div
        ref={panelRef}
        className="flex h-full w-full flex-col gap-2 rounded-[16px] border border-nl-line bg-nl-bg p-4 shadow-nl-float motion-safe:animate-note-enter"
        role="dialog"
        aria-label="Connections graph"
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-nl-ink-3">
            Connections
          </span>
          <button
            aria-label={LABELS.closeGraph}
            className="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection"
            onClick={onClose}
            type="button"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <ConnectionGraph
          connections={connections}
          onOverridesChange={onOverridesChange}
          onDragActiveChange={onDragActiveChange}
          onReset={onReset}
          resetVersion={resetVersion}
          onSelectNode={(node) => {
            onClose();
            onSelectNode(node);
          }}
          overrides={overrides}
          presentation={presentation}
        />
      </div>
    </div>
  );
};
