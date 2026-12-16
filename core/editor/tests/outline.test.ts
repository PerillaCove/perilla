import { describe, expect, it } from "vitest";
import { activeOutlineBlockId, type MeasuredHeading } from "../outline";

const measured = (
  blockId: string,
  top: number,
  height = 32,
): MeasuredHeading => ({ blockId, top, height });

describe("activeOutlineBlockId", () => {
  it("has no active heading when there are no headings", () => {
    expect(activeOutlineBlockId([], 400)).toBe(null);
  });

  it("has no active heading above the first one", () => {
    const headings = [measured("a", 500), measured("b", 900)];

    expect(activeOutlineBlockId(headings, 400)).toBe(null);
  });

  it("names the last heading that has passed the threshold", () => {
    const headings = [
      measured("a", 100),
      measured("b", 250),
      measured("c", 900),
    ];

    expect(activeOutlineBlockId(headings, 400)).toBe("b");
  });

  it("counts a heading sitting exactly on the threshold as passed", () => {
    const headings = [measured("a", 100), measured("b", 400)];

    expect(activeOutlineBlockId(headings, 400)).toBe("b");
  });

  it("never names an invisible heading", () => {
    // Zero height means folded away or inside a chunk the browser skipped —
    // a highlight for something the writer cannot see would lie.
    const headings = [
      measured("a", 100),
      measured("b", 250, 0),
      measured("c", 900),
    ];

    expect(activeOutlineBlockId(headings, 400)).toBe("a");
  });

  it("has no active heading when every passed heading is invisible", () => {
    const headings = [measured("a", 100, 0), measured("b", 250, 0)];

    expect(activeOutlineBlockId(headings, 400)).toBe(null);
  });

  it("tells identically-titled headings apart by identity", () => {
    // Two sections may share a title; the id, not the text, is the answer.
    const headings = [measured("dup-1", 100), measured("dup-2", 300)];

    expect(activeOutlineBlockId(headings, 400)).toBe("dup-2");
  });
});
