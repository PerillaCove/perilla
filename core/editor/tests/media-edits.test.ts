import { describe, expect, it } from "vitest";
import { createSlateEditor } from "platejs";
import { noteEditorPlugins } from "../editor-plugins";
import { insertMediaBlock, placeCover } from "../media-edits";

const paragraph = (text: string) => ({ type: "p", children: [{ text }] });

const makeEditor = (value: unknown[]) =>
  createSlateEditor({ value: value as never });

const makeWritingEditor = (value: unknown[]) =>
  createSlateEditor({
    plugins: noteEditorPlugins,
    shouldNormalizeEditor: true,
    value: value as never,
  });

const covers = (editor: { children: unknown[] }) =>
  editor.children.filter(
    (node) => (node as { type?: string }).type === "cover",
  ) as { assetId: string; alt: string; caption?: string }[];

describe("placeCover", () => {
  it("inserts a cover at the top when the writing has none", () => {
    const editor = makeEditor([paragraph("body")]);
    placeCover(editor, { id: "asset-1", originalFilename: "dawn.webp" });
    expect((editor.children[0] as { type: string }).type).toBe("cover");
    expect(covers(editor)).toEqual([
      {
        type: "cover",
        assetId: "asset-1",
        alt: "",
        children: [{ text: "" }],
      },
    ]);
  });

  it("a second cover replaces the first instead of adding one", () => {
    const editor = makeEditor([paragraph("body")]);
    placeCover(editor, { id: "asset-1", originalFilename: "dawn.webp" });
    placeCover(editor, { id: "asset-2", originalFilename: "dusk.webp" });
    const all = covers(editor);
    expect(all).toHaveLength(1);
    expect(all[0].assetId).toBe("asset-2");
  });

  it("replacing the cover clears the old image description", () => {
    const editor = makeEditor([paragraph("body")]);
    placeCover(editor, { id: "asset-1", originalFilename: "dawn.webp" });
    editor.tf.setNodes({ alt: "The old image" } as never, { at: [0] });
    placeCover(editor, { id: "asset-2", originalFilename: "dusk.webp" });
    expect(covers(editor)[0].alt).toBe("");
  });

  it("replacing the cover drops the caption written for the old image", () => {
    const editor = makeEditor([paragraph("body")]);
    placeCover(editor, { id: "asset-1", originalFilename: "dawn.webp" });
    editor.tf.setNodes({ caption: "the old harbor" } as never, { at: [0] });
    placeCover(editor, { id: "asset-2", originalFilename: "dusk.webp" });
    expect(covers(editor)[0].caption).toBeUndefined();
  });
});

describe("insertMediaBlock", () => {
  const stillOf = (assetId: string) => ({
    assetId,
    mimeType: "image/webp",
    filename: "shot.webp",
  });
  const types = (editor: { children: unknown[] }) =>
    editor.children.map((node) => (node as { type: string }).type);

  it("replaces the empty paragraph the caret sits in — no blank line stays behind", () => {
    // The divider already lands this way; media must not leave the "make
    // room" paragraph above itself as an undeletable-looking gap.
    const editor = makeEditor([paragraph("above"), paragraph("")]);
    editor.tf.select({ path: [1, 0], offset: 0 });
    insertMediaBlock(editor, stillOf("asset-1"));
    expect(types(editor)).toEqual(["p", "image", "p"]);
    expect(editor.selection).toEqual({
      anchor: { path: [2, 0], offset: 0 },
      focus: { path: [2, 0], offset: 0 },
    });
  });

  it("splits a filled paragraph at the caret", () => {
    const editor = makeEditor([paragraph("abcdef")]);
    editor.tf.select({ path: [0, 0], offset: 3 });
    insertMediaBlock(editor, stillOf("asset-1"));
    expect(types(editor)).toEqual(["p", "image", "p"]);
    expect(editor.selection).toEqual({
      anchor: { path: [2, 0], offset: 0 },
      focus: { path: [2, 0], offset: 0 },
    });
  });

  it("opens an existing writing ending in media with a paragraph below it", () => {
    const editor = makeWritingEditor([
      {
        type: "image",
        assetId: "asset-1",
        alt: "shot.webp",
        children: [{ text: "" }],
      },
    ]);

    expect(types(editor)).toEqual(["image", "p"]);
  });

  it("undoes the media and its continuation paragraph together", () => {
    const editor = makeEditor([paragraph("above"), paragraph("")]);
    editor.tf.select({ path: [1, 0], offset: 0 });
    insertMediaBlock(editor, stillOf("asset-1"));

    editor.tf.undo();

    expect(types(editor)).toEqual(["p", "p"]);
  });
});
