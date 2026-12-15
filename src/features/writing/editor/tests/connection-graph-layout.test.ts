import { describe, expect, it } from "vitest";
import {
  EMPTY_OVERRIDES,
  parseGraphLayout,
  pruneGraphLayout,
} from "../connection-graph-layout";

describe("parseGraphLayout", () => {
  it("accepts a published layout", () => {
    const layout = { "b-a": { x: 12, y: 34 }, "note:garden": { x: 56, y: 78 } };
    expect(parseGraphLayout(layout)).toEqual(layout);
  });

  it("returns nothing for corrupt or non-object JSON", () => {
    for (const raw of [null, "", "{nope", "[]", "null", "42", '"drag"']) {
      expect(parseGraphLayout(raw)).toEqual({});
    }
  });

  it("drops malformed entries and keeps valid ones", () => {
    expect(
      parseGraphLayout({
        good: { x: 10, y: 20 },
        strings: { x: "5", y: 6 },
        missing: { x: 5 },
        nan: { x: Number.NaN, y: 1 },
        nothing: null,
      }),
    ).toEqual({ good: { x: 10, y: 20 } });
  });

  it("preserves finite world coordinates outside the original scene", () => {
    expect(parseGraphLayout({ far: { x: -50, y: 400 } })).toEqual({
      far: { x: -50, y: 400 },
    });
  });
});

describe("pruneGraphLayout", () => {
  it("keeps only ids that still name a node", () => {
    expect(
      pruneGraphLayout(
        { "b-a": { x: 10, y: 20 }, "b-gone": { x: 30, y: 40 } },
        new Set(["b-a", "b-b"]),
      ),
    ).toEqual({ "b-a": { x: 10, y: 20 } });
  });

  it("returns the same object when nothing is stale", () => {
    const layout = { "b-a": { x: 10, y: 20 } };
    expect(pruneGraphLayout(layout, new Set(["b-a"]))).toBe(layout);
  });

  it("empties to the shared empty layout", () => {
    expect(pruneGraphLayout({ "b-gone": { x: 1, y: 2 } }, new Set())).toBe(
      EMPTY_OVERRIDES,
    );
  });
});
