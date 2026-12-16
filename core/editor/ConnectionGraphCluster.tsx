import {
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { LABELS } from "@writing-system/host/user-facing-labels";
import { clipLine } from "./writing-search";
import type { GraphNode } from "./connection-graph-model";
import {
  GRAPH_CLUSTER_RADIUS,
  type GraphCluster,
  type PositionedGraphNode,
} from "./connection-graph-presentation";

const GRAPH_LABEL_MAX = 24;

export type ClusterPortAction = "reveal" | "select";

export const clusterPortAction = (
  pointerType: string,
  labelVisible: boolean,
): ClusterPortAction =>
  pointerType === "touch" && !labelVisible ? "reveal" : "select";

const portLabelStyle = (x: number, y: number): CSSProperties => {
  if (Math.abs(y) > Math.abs(x)) {
    return y < 0
      ? { bottom: "30px", left: "50%", transform: "translateX(-50%)" }
      : { left: "50%", top: "30px", transform: "translateX(-50%)" };
  }
  return x < 0
    ? { right: "30px", top: "50%", transform: "translateY(-50%)" }
    : { left: "30px", top: "50%", transform: "translateY(-50%)" };
};

const portLabel = (node: GraphNode) => {
  if (node.missing || node.blockId) return node.label;
  return LABELS.headingConnectionsWholeNote;
};

/** One foreign writing whose two-or-more connected places are ports. */
export const ConnectionGraphCluster = ({
  activeId,
  canvasSize,
  cluster,
  draggable,
  expanded,
  index,
  neighborhood,
  nodeById,
  onHoldNode,
  onPointerCancel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onReleaseNode,
  onSelectNode,
  onToggle,
}: {
  activeId: string | null;
  canvasSize: { width: number; height: number };
  cluster: GraphCluster;
  draggable: boolean;
  expanded: boolean;
  index: number;
  neighborhood: ReadonlySet<string> | null;
  nodeById: ReadonlyMap<string, PositionedGraphNode>;
  onHoldNode(id: string): void;
  onPointerCancel(event: ReactPointerEvent<HTMLButtonElement>): void;
  onPointerDown(event: ReactPointerEvent<HTMLButtonElement>): void;
  onPointerMove(event: ReactPointerEvent<HTMLButtonElement>): void;
  onPointerUp(event: ReactPointerEvent<HTMLButtonElement>): void;
  onReleaseNode(): void;
  onSelectNode(node: GraphNode): void;
  onToggle(): void;
}) => {
  // Touch focus can arrive between pointer-down and pointer-up. Snapshot the
  // label state at the start of the tap so that focus cannot turn a first
  // reveal into an accidental selection.
  const touchPressRef = useRef<{
    action: ClusterPortAction;
    nodeId: string;
  } | null>(null);
  const suppressPortClickRef = useRef<string | null>(null);
  const held = cluster.nodeIds.includes(activeId ?? "");
  const dimmed =
    neighborhood !== null &&
    !cluster.nodeIds.some((id) => neighborhood.has(id));
  const canvasWidth = canvasSize.width || 400;
  const canvasHeight = canvasSize.height || 400;

  return (
    <div
      className={`nl-graph-node absolute transition-opacity duration-200 ${
        dimmed ? "opacity-30" : ""
      }`}
      data-cluster-id={cluster.id}
      data-graph-entity-id={cluster.id}
      style={{
        left: `${cluster.x}%`,
        top: `${cluster.y}%`,
        height: `${GRAPH_CLUSTER_RADIUS * 2 + 24}px`,
        width: `${GRAPH_CLUSTER_RADIUS * 2 + 24}px`,
        animationDelay: `${Math.min(index * 35, 350)}ms`,
      }}
    >
      <button
        aria-expanded={expanded}
        aria-label={`${expanded ? "Hide" : "Show"} section labels for ${cluster.noteTitle}`}
        className={`nl-graph-surface nl-graph-surface-action absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-dashed px-2 text-center text-[10px] font-semibold leading-[14px] shadow-nl transition-[background-color,border-color,color,box-shadow] duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection ${
          expanded || held
            ? "nl-graph-surface-accent-soft"
            : "text-nl-ink hover:text-nl-connection-ink"
        } ${
          draggable
            ? "cursor-grab touch-none active:cursor-grabbing data-[dragging]:z-10 data-[dragging]:cursor-grabbing data-[dragging]:shadow-nl-float"
            : "cursor-pointer"
        }`}
        onClick={onToggle}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={onPointerCancel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        style={{
          height: `${GRAPH_CLUSTER_RADIUS * 2}px`,
          width: `${GRAPH_CLUSTER_RADIUS * 2}px`,
        }}
        title={`${cluster.noteTitle} · ${cluster.nodeIds.length} connections`}
        type="button"
      >
        <span className="max-h-[30px] w-[68px] overflow-hidden">
          {clipLine(cluster.noteTitle, 30)}
        </span>
      </button>

      {cluster.nodeIds.map((id) => {
        const node = nodeById.get(id);
        if (!node) return null;
        const offsetX = ((node.x - cluster.x) / 100) * canvasWidth;
        const offsetY = ((node.y - cluster.y) / 100) * canvasHeight;
        const label = portLabel(node);
        const labelVisible = expanded || activeId === node.id;
        const revealOrSelect = (action: ClusterPortAction) => {
          if (action === "reveal") onHoldNode(node.id);
          else onSelectNode(node);
        };
        return (
          <button
            aria-label={`${cluster.noteTitle} — ${label}`}
            className={`group/port absolute z-10 h-[30px] w-[30px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection ${
              neighborhood && !neighborhood.has(node.id) ? "opacity-30" : ""
            }`}
            data-node-id={node.id}
            data-graph-block-id={node.blockId ?? ""}
            key={node.id}
            onBlur={() => {
              if (touchPressRef.current?.nodeId === node.id) {
                touchPressRef.current = null;
              }
              onReleaseNode();
            }}
            onClick={(event) => {
              if (suppressPortClickRef.current === node.id) {
                suppressPortClickRef.current = null;
                return;
              }
              const pointerType =
                "pointerType" in event.nativeEvent
                  ? String(event.nativeEvent.pointerType)
                  : "";
              revealOrSelect(clusterPortAction(pointerType, labelVisible));
            }}
            onFocus={() => {
              if (touchPressRef.current?.nodeId !== node.id) {
                onHoldNode(node.id);
              }
            }}
            onMouseEnter={() => onHoldNode(node.id)}
            onMouseLeave={(event) => {
              if (document.activeElement !== event.currentTarget)
                onReleaseNode();
            }}
            onPointerCancel={() => {
              if (touchPressRef.current?.nodeId === node.id) {
                touchPressRef.current = null;
              }
            }}
            onPointerDown={(event) => {
              if (event.pointerType !== "touch") {
                suppressPortClickRef.current = null;
                return;
              }
              touchPressRef.current = {
                action: clusterPortAction("touch", labelVisible),
                nodeId: node.id,
              };
            }}
            onPointerUp={(event) => {
              if (event.pointerType !== "touch") return;
              const press = touchPressRef.current;
              touchPressRef.current = null;
              suppressPortClickRef.current = node.id;
              revealOrSelect(
                press?.nodeId === node.id
                  ? press.action
                  : clusterPortAction("touch", labelVisible),
              );
            }}
            style={{
              left: `calc(50% + ${offsetX}px)`,
              top: `calc(50% + ${offsetY}px)`,
            }}
            title={`${cluster.noteTitle} — ${label}`}
            type="button"
          >
            <span
              aria-hidden="true"
              className={`absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border shadow-nl transition-transform duration-150 group-hover/port:scale-125 ${
                node.missing
                  ? "border-nl-danger bg-nl-danger-soft"
                  : node.blockId === null
                    ? "border-nl-connection-deep bg-nl-connection"
                    : "border-nl-connection bg-nl-panel group-hover/port:bg-nl-connection-soft"
              }`}
            />
            <span
              aria-hidden="true"
              className={`nl-graph-surface pointer-events-none absolute z-20 max-w-[124px] truncate whitespace-nowrap rounded-full border px-2 py-1 text-[10px] font-semibold text-nl-ink shadow-nl transition-opacity duration-150 ${
                labelVisible ? "opacity-100" : "opacity-0"
              }`}
              style={portLabelStyle(offsetX, offsetY)}
            >
              {clipLine(label, GRAPH_LABEL_MAX)}
            </span>
          </button>
        );
      })}
    </div>
  );
};
