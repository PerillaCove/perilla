import { describe, expect, it } from "vitest";
import {
  hasSectionContent,
  headingsHiding,
  hiddenBlockIndexes,
  sectionEnd,
} from "../heading-sections";
import type { WritingValue } from "../writing-types";

const heading = (type: string, blockId: string) =>
  ({
    type,
    blockId,
    children: [{ text: blockId }],
  }) as unknown as WritingValue[number];
const paragraph = (text = "prose") =>
  ({
    type: "p",
    children: [{ text }],
  }) as unknown as WritingValue[number];
const cover = () =>
  ({
    type: "cover",
    assetId: "a1",
    alt: "",
    children: [{ text: "" }],
  }) as unknown as WritingValue[number];

const hidden = (value: WritingValue, ...collapsed: string[]) =>
  [...hiddenBlockIndexes(value, new Set(collapsed))].sort((a, b) => a - b);

describe("heading sections", () => {
  it("runs a section to the next heading of the same or shallower level", () => {
    const value = [
      heading("h2", "first"),
      paragraph(),
      heading("h3", "deeper"),
      paragraph(),
      heading("h2", "second"),
      paragraph(),
    ];

    expect(sectionEnd(value, 0)).toBe(4);
    expect(sectionEnd(value, 2)).toBe(4);
    // The last heading's section runs to the end of the document.
    expect(sectionEnd(value, 4)).toBe(6);
  });

  it("takes a section's deeper headings with it when it collapses", () => {
    const value = [
      heading("h2", "first"),
      paragraph(),
      heading("h3", "deeper"),
      paragraph(),
      heading("h2", "second"),
      paragraph(),
    ];

    expect(hidden(value, "first")).toEqual([1, 2, 3]);
    // The heading is what stays visible; only what is under it goes.
    expect(hidden(value, "second")).toEqual([5]);
  });

  it("has nothing to collapse under a heading with no content", () => {
    const value = [
      heading("h2", "first"),
      heading("h2", "second"),
      paragraph(),
    ];

    expect(hasSectionContent(value, 0)).toBe(false);
    expect(hasSectionContent(value, 1)).toBe(true);
    expect(hidden(value, "first")).toEqual([]);
  });

  it("has no section under a block that is not a heading", () => {
    const value = [paragraph(), heading("h2", "first"), paragraph()];

    expect(hasSectionContent(value, 0)).toBe(false);
    expect(sectionEnd(value, 0)).toBe(1);
  });

  it("names every heading hiding a block, innermost first", () => {
    const value = [
      heading("h2", "outer"),
      paragraph(),
      heading("h3", "inner"),
      paragraph(),
    ];

    expect(headingsHiding(value, new Set(["outer", "inner"]), 3)).toEqual([
      "inner",
      "outer",
    ]);
    // Revealing that block means expanding both, so both are named.
    expect(headingsHiding(value, new Set(["outer"]), 3)).toEqual(["outer"]);
    expect(headingsHiding(value, new Set(["inner"]), 1)).toEqual([]);
    expect(headingsHiding(value, new Set(["outer"]), 0)).toEqual([]);
  });

  it("never names a section as hiding the heading that closes it", () => {
    // The heading that ends a collapsed section is visible by definition —
    // travelling to it must not expand the fold above it.
    const value = [
      heading("h2", "a"),
      paragraph(),
      heading("h2", "b"),
      paragraph(),
    ];
    expect(headingsHiding(value, new Set(["a"]), 2)).toEqual([]);

    // A shallower successor closes it too...
    const shallower = [heading("h3", "x"), paragraph(), heading("h2", "y")];
    expect(headingsHiding(shallower, new Set(["x"]), 2)).toEqual([]);

    // ...but a deeper successor is inside it, and stays hidden.
    const deeper = [heading("h2", "a"), paragraph(), heading("h3", "c")];
    expect(headingsHiding(deeper, new Set(["a"]), 2)).toEqual(["a"]);
  });

  it("hides nothing for a collapsed id that no longer names a heading", () => {
    const value = [heading("h2", "first"), paragraph()];

    expect(hidden(value, "deleted")).toEqual([]);
    expect(headingsHiding(value, new Set(["deleted"]), 1)).toEqual([]);
  });

  it("leaves a cover above the first heading out of every section", () => {
    const value = [cover(), heading("h2", "first"), paragraph()];

    expect(hidden(value, "first")).toEqual([2]);
    expect(headingsHiding(value, new Set(["first"]), 0)).toEqual([]);
  });
});
