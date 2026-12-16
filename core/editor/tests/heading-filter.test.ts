import { describe, expect, it } from "vitest";
import { filterHeadingGroups, type HeadingGroup } from "../heading-filter";

const entry = (noteId: string, blockId: string, text: string) => ({
  noteId,
  blockId,
  level: 2 as const,
  text,
  path: [0],
});

const groups: HeadingGroup[] = [
  {
    noteId: "self",
    noteTitle: null,
    headings: [
      entry("self", "b-roots", "Roots"),
      entry("self", "b-sea", "Sea"),
    ],
  },
  {
    noteId: "garden",
    noteTitle: "Garden",
    headings: [entry("garden", "b-soil", "Soil")],
  },
  { noteId: "empty", noteTitle: "Empty Note", headings: [] },
];

describe("filterHeadingGroups", () => {
  it("keeps non-empty groups in order when the query is blank", () => {
    expect(
      filterHeadingGroups(groups, "").map((group) => group.noteId),
    ).toEqual(["self", "garden"]);
  });

  it("matches heading text across notes", () => {
    const result = filterHeadingGroups(groups, "soi");
    expect(result).toHaveLength(1);
    expect(result[0].headings.map((heading) => heading.text)).toEqual(["Soil"]);
  });

  it("matching a note title keeps that note's whole outline", () => {
    const result = filterHeadingGroups(groups, "garden");
    expect(result).toHaveLength(1);
    expect(result[0].headings.map((heading) => heading.text)).toEqual(["Soil"]);
  });
});
