import { expect, it } from "vitest";
import { preparePublication, checkDocument } from "./publication";

it("exports only the chosen writing and its referenced media", () => {
  const notes = [
    {
      id: "a",
      title: "A",
      document: [
        { type: "image", assetId: "visible", children: [{ text: "" }] },
      ],
    },
    {
      id: "b",
      title: "Private",
      document: [
        { type: "image", assetId: "hidden", children: [{ text: "" }] },
      ],
    },
  ];
  const result = preparePublication(notes, new Set(["a"]));
  expect(result.pages.map((p) => p.slug)).toEqual(["a"]);
  expect([...result.assets]).toEqual(["visible"]);
  expect(JSON.stringify(result.pages)).not.toContain("Private");
});

it("refuses to silently erase unsupported embeds on opening a draft", () => {
  const value = [{ type: "embed", component: "unregistered", props: {} }];
  expect(() => checkDocument({ schemaVersion: 1, value })).toThrow(
    /unsupported embed/i,
  );
});

it("stops before an older editor can overwrite a newer document", () => {
  const value = [{ type: "p", children: [{ text: "Keep this" }] }];
  expect(() => checkDocument({ schemaVersion: 2, value })).toThrow(/version/i);
  expect(() =>
    checkDocument([...value, { type: "unknown", children: [] }]),
  ).toThrow(/block/i);
});

it("keeps untitled drafts reachable from separate directory entries", () => {
  const notes = ["a", "b"].map((id) => ({
    id,
    title: "",
    document: [{ type: "p", children: [{ text: id }] }],
  }));
  const { pages } = preparePublication(notes, new Set(["a", "b"]));
  expect(pages.every((page) => page.title.trim().length > 0)).toBe(true);
  expect(new Set(pages.map((page) => page.slug)).size).toBe(2);
});
