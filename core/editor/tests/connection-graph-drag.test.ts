import { describe, expect, it } from "vitest";
import {
  createGraphDragPlanner,
  graphEdgesForNodes,
  graphDragPoint,
  indexGraphEdges,
} from "../connection-graph-drag";
import type { GraphEdge } from "../connection-graph-model";
import type { GraphPresentation } from "../connection-graph-presentation";
import { paintGraphDragFrame } from "../use-connection-graph-drag";

const edge = (id: string, sourceId: string, targetId: string): GraphEdge => ({
  id,
  sourceId,
  targetId,
  cross: false,
  missing: false,
  count: 1,
});

const guardedIndex = <Value>(
  entries: ReadonlyMap<string, Value>,
  reads: string[],
  traversalError: string,
) => {
  const forbidTraversal = () => {
    throw new Error(traversalError);
  };
  return {
    size: 10_000,
    get(id: string) {
      reads.push(id);
      return entries.get(id);
    },
    has: (id: string) => entries.has(id),
    entries: forbidTraversal,
    keys: forbidTraversal,
    values: forbidTraversal,
    forEach: forbidTraversal,
    [Symbol.iterator]: forbidTraversal,
  } as unknown as ReadonlyMap<string, Value>;
};

describe("graph drag geometry", () => {
  it("converts pointer pixels through the camera scale into graph coordinates", () => {
    expect(
      graphDragPoint(
        { x: 50, y: 50 },
        { x: 40, y: -80 },
        { width: 400, height: 800 },
        2,
      ),
    ).toEqual({ x: 55, y: 45 });
  });

  it("uses the space revealed by zooming out while keeping the entity visible", () => {
    expect(
      graphDragPoint(
        { x: 50, y: 50 },
        { x: 400, y: 0 },
        { width: 400, height: 300 },
        0.5,
        {
          center: { x: 200, y: 150 },
          halfSize: { x: 50, y: 20 },
        },
      ),
    ).toEqual({ x: 125, y: 50 });
  });

  it("previews only a compound subject's members, not its neighbors", () => {
    const presentation: GraphPresentation = {
      overrides: {},
      nodes: [
        {
          writingKind: "private",
          local: false,
          id: "a",
          noteId: "garden",
          blockId: "a",
          label: "A",
          noteTitle: "Garden",
          missing: false,
          x: 20,
          y: 30,
        },
        {
          writingKind: "private",
          local: false,
          id: "b",
          noteId: "garden",
          blockId: "b",
          label: "B",
          noteTitle: "Garden",
          missing: false,
          x: 22,
          y: 34,
        },
        {
          writingKind: "private",
          local: true,
          id: "other",
          noteId: "self",
          blockId: "other",
          label: "Other",
          noteTitle: null,
          missing: false,
          x: 50,
          y: 50,
        },
      ],
      captions: [],
      clusters: [
        {
          id: "cluster:garden",
          noteId: "garden",
          noteTitle: "Garden",
          nodeIds: ["a", "b"],
          x: 20,
          y: 30,
        },
      ],
      entities: [
        {
          id: "cluster:garden",
          kind: "cluster",
          nodeIds: ["a", "b"],
          x: 20,
          y: 30,
        },
        {
          id: "other",
          kind: "node",
          nodeIds: ["other"],
          x: 50,
          y: 50,
        },
      ],
      overrideIds: new Set(["cluster:garden", "a", "b", "other"]),
    };

    const moved = createGraphDragPlanner(presentation)(
      presentation.entities[0],
    ).preview({ x: 30, y: 45 });

    expect(moved.entities).toEqual([{ id: "cluster:garden", x: 30, y: 45 }]);
    expect(moved.nodes).toEqual([
      { id: "a", x: 30, y: 45 },
      { id: "b", x: 32, y: 49 },
    ]);
  });

  it("previews a scattered caption from only its writing's moved nodes", () => {
    const presentation: GraphPresentation = {
      overrides: {},
      nodes: [
        {
          writingKind: "private",
          local: false,
          id: "a",
          noteId: "garden",
          blockId: "a",
          label: "A",
          noteTitle: "Garden",
          missing: false,
          x: 20,
          y: 30,
        },
        {
          writingKind: "private",
          local: false,
          id: "b",
          noteId: "garden",
          blockId: "b",
          label: "B",
          noteTitle: "Garden",
          missing: false,
          x: 40,
          y: 50,
        },
      ],
      captions: [
        {
          id: "caption:garden",
          writingKind: "private",
          noteId: "garden",
          noteTitle: "Garden",
          x: 30,
          y: 47,
        },
      ],
      clusters: [],
      entities: [
        { id: "a", kind: "node", nodeIds: ["a"], x: 20, y: 30 },
        { id: "b", kind: "node", nodeIds: ["b"], x: 40, y: 50 },
        {
          id: "caption:garden",
          kind: "caption",
          nodeIds: [],
          x: 30,
          y: 47,
        },
      ],
      overrideIds: new Set(["a", "b"]),
    };

    expect(
      createGraphDragPlanner(presentation)(presentation.entities[0]).preview({
        x: 30,
        y: 40,
      }),
    ).toEqual({
      entities: [
        { id: "a", x: 30, y: 40 },
        { id: "caption:garden", x: 35, y: 52 },
      ],
      nodes: [{ id: "a", x: 30, y: 40 }],
    });
  });

  it("never revisits unrelated nodes after preparing the drag plan", () => {
    let hotPath = false;
    const unrelated: GraphPresentation["nodes"] = Array.from(
      { length: 5_000 },
      (_, index) =>
        new Proxy(
          {
            writingKind: "private",
            local: true,
            id: `other-${index}`,
            noteId: `other-note-${index}`,
            blockId: `other-block-${index}`,
            label: `Other ${index}`,
            noteTitle: null,
            missing: false,
            x: index,
            y: index,
          },
          {
            get(target, property, receiver) {
              if (hotPath) {
                throw new Error(`hot path read unrelated node ${index}`);
              }
              return Reflect.get(target, property, receiver);
            },
          },
        ),
    );
    const subject = {
      id: "a",
      kind: "node" as const,
      nodeIds: ["a"],
      x: 20,
      y: 30,
    };
    const nodes: GraphPresentation["nodes"] = [
      {
        writingKind: "private",
        local: true,
        id: "a",
        noteId: "self",
        blockId: "a",
        label: "A",
        noteTitle: null,
        missing: false,
        x: 20,
        y: 30,
      },
      ...unrelated,
    ];
    const protectedNodes = new Proxy(nodes, {
      get(target, property, receiver) {
        if (hotPath) {
          throw new Error("hot path revisited the complete node collection");
        }
        return Reflect.get(target, property, receiver);
      },
    });
    const presentation: GraphPresentation = {
      overrides: {},
      nodes: protectedNodes,
      captions: [],
      clusters: [],
      entities: [subject],
      overrideIds: new Set(["a"]),
    };
    const plan = createGraphDragPlanner(presentation)(subject);

    hotPath = true;

    expect(plan.preview({ x: 25, y: 35 })).toEqual({
      entities: [{ id: "a", x: 25, y: 35 }],
      nodes: [{ id: "a", x: 25, y: 35 }],
    });
  });

  it("reads adjacency only for moved nodes, never the full edge index", () => {
    const ab = edge("ab", "a", "b");
    const bc = edge("bc", "b", "c");
    const reads: string[] = [];
    const local = new Map<string, readonly GraphEdge[]>([
      ["a", [ab]],
      ["b", [ab, bc]],
    ]);
    const indexed = guardedIndex(
      local,
      reads,
      "drag hot path traversed the complete edge index",
    );

    expect(graphEdgesForNodes(indexed, ["a", "b"])).toEqual([ab, bc]);
    expect(reads).toEqual(["a", "b"]);
  });

  it("writes only moved entities and incident paths for a drag frame", () => {
    const entity = () =>
      ({ style: { left: "", top: "" } }) as unknown as HTMLElement;
    const path = () => {
      const attributes = new Map<string, string>();
      return {
        element: {
          getAttribute: (name: string) => attributes.get(name) ?? null,
          setAttribute: (name: string, value: string) =>
            attributes.set(name, value),
        } as unknown as SVGPathElement,
      };
    };
    const moved = entity();
    const unrelated = entity();
    const incidentPath = path();
    const unrelatedPath = path();
    const ab = edge("ab", "a", "b");
    const de = edge("de", "d", "e");
    const pathCalls: string[] = [];
    const entityReads: string[] = [];
    const edgeReads: string[] = [];
    const nodeReads: string[] = [];

    paintGraphDragFrame({
      preview: {
        entities: [{ id: "a", x: 25, y: 35 }],
        nodes: [{ id: "a", x: 25, y: 35 }],
      },
      edges: [ab],
      entityElements: guardedIndex(
        new Map([
          ["a", moved],
          ["unrelated", unrelated],
        ]),
        entityReads,
        "drag frame traversed the complete entity index",
      ),
      edgeElements: guardedIndex(
        new Map([
          ["ab", incidentPath.element],
          [de.id, unrelatedPath.element],
        ]),
        edgeReads,
        "drag frame traversed the complete edge-element index",
      ),
      nodeById: guardedIndex(
        new Map([
          ["a", { x: 20, y: 30 }],
          ["b", { x: 40, y: 50 }],
          ["d", { x: 60, y: 70 }],
          ["e", { x: 80, y: 90 }],
        ]),
        nodeReads,
        "drag frame traversed the complete node index",
      ),
      pathFor: (current, nodeAt) => {
        pathCalls.push(current.id);
        const source = nodeAt(current.sourceId)!;
        const target = nodeAt(current.targetId)!;
        return `M ${source.x} ${source.y} L ${target.x} ${target.y}`;
      },
    });

    expect(moved.style.left).toBe("25%");
    expect(moved.style.top).toBe("35%");
    expect(unrelated.style.left).toBe("");
    expect(unrelated.style.top).toBe("");
    expect(incidentPath.element.getAttribute("d")).toBe("M 25 35 L 40 50");
    expect(unrelatedPath.element.getAttribute("d")).toBeNull();
    expect(pathCalls).toEqual(["ab"]);
    expect(entityReads).toEqual(["a"]);
    expect(edgeReads).toEqual(["ab"]);
    expect(nodeReads).toEqual(["b"]);
  });

  it("indexes and returns only incident edges without duplicates", () => {
    const ab = edge("ab", "a", "b");
    const bc = edge("bc", "b", "c");
    const de = edge("de", "d", "e");
    const index = indexGraphEdges([ab, bc, de]);

    expect(graphEdgesForNodes(index, ["a", "b"])).toEqual([ab, bc]);
  });
});
