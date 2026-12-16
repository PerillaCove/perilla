// @vitest-environment happy-dom
import { act, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import {
  clusterPortAction,
  ConnectionGraphCluster,
} from "../ConnectionGraphCluster";
import type {
  GraphCluster,
  PositionedGraphNode,
} from "../connection-graph-presentation";

const sectionNode: PositionedGraphNode = {
  writingKind: "private",
  local: false,
  id: "section-1",
  noteId: "note-1",
  blockId: "heading-1",
  label: "Hot chocolate",
  noteTitle: "Integrated Gastronomy",
  missing: false,
  x: 44,
  y: 50,
};

const cluster: GraphCluster = {
  id: "cluster:note-1",
  noteId: "note-1",
  noteTitle: "Integrated Gastronomy",
  nodeIds: [sectionNode.id],
  x: 50,
  y: 50,
};

describe("a clustered connection port", () => {
  it("reveals its hidden label on the first touch, then selects it", () => {
    expect(clusterPortAction("touch", false)).toBe("reveal");
    expect(clusterPortAction("touch", true)).toBe("select");
  });

  it("keeps the first touch inside the cluster and selects on the second", () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const onHoldNode = vi.fn();
    const onSelectNode = vi.fn();
    const Harness = () => {
      const [activeId, setActiveId] = useState<string | null>(null);
      return createElement(ConnectionGraphCluster, {
        activeId,
        canvasSize: { width: 400, height: 400 },
        cluster,
        draggable: false,
        expanded: false,
        index: 0,
        neighborhood: null,
        nodeById: new Map([[sectionNode.id, sectionNode]]),
        onHoldNode: (id: string) => {
          onHoldNode(id);
          setActiveId(id);
        },
        onPointerCancel: () => {},
        onPointerDown: () => {},
        onPointerMove: () => {},
        onPointerUp: () => {},
        onReleaseNode: () => setActiveId(null),
        onSelectNode,
        onToggle: () => {},
      });
    };
    const touch = (type: "pointerdown" | "pointerup") =>
      new PointerEvent(type, {
        bubbles: true,
        button: 0,
        pointerId: 1,
        pointerType: "touch",
      });

    try {
      act(() => root.render(createElement(Harness)));
      const port = host.querySelector<HTMLButtonElement>(
        `[data-node-id="${sectionNode.id}"]`,
      )!;

      act(() => {
        port.dispatchEvent(touch("pointerdown"));
        port.focus();
        port.dispatchEvent(touch("pointerup"));
        port.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      expect(onHoldNode).toHaveBeenCalledWith(sectionNode.id);
      expect(onSelectNode).not.toHaveBeenCalled();

      act(() => {
        port.dispatchEvent(touch("pointerdown"));
        port.dispatchEvent(touch("pointerup"));
        port.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      expect(onSelectNode).toHaveBeenCalledOnce();
      expect(onSelectNode).toHaveBeenCalledWith(sectionNode);
    } finally {
      act(() => root.unmount());
    }
  });

  it("selects immediately for pointers that can reveal the label on hover", () => {
    expect(clusterPortAction("mouse", false)).toBe("select");
    expect(clusterPortAction("pen", false)).toBe("select");
    expect(clusterPortAction("", false)).toBe("select");
  });
});
