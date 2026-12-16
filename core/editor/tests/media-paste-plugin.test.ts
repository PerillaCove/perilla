// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { createPlateEditor } from "platejs/react";
import { MediaPastePlugin } from "../media-paste-plugin";
import { noteEditorPlugins } from "../editor-plugins";
import { collectAssetIds, remapAssetIds } from "../../asset-references";

const video = [
  {
    type: "embed",
    component: "video",
    props: { assetId: "movie", posterAssetId: "poster" },
    children: [{ text: "" }],
  },
];

it("keeps typing live while a pasted video and poster are copied and inserts at the tracked selection", async () => {
  const editor = createPlateEditor({
    plugins: noteEditorPlugins,
    value: [{ type: "p", children: [{ text: "left right" }] }],
  });
  editor.tf.select({ path: [0, 0], offset: 5 });
  let finish!: (value: typeof editor.children) => void;
  const ready = new Promise<typeof editor.children>((resolve) => {
    finish = resolve;
  });
  editor.setOption(MediaPastePlugin, "importFragment", () => ready);
  editor.tf.insertFragment(video);
  expect(editor.api.string([])).toBe("left right");
  editor.tf.insertText("typed ");
  finish(remapAssetIds(video, (id) => `copy-${id}`));
  await ready;
  await Promise.resolve();
  expect(editor.api.string([])).toBe("left typed right");
  expect(collectAssetIds(editor.children)).toEqual([
    "copy-movie",
    "copy-poster",
  ]);
});

it("handles Plate's structured clipboard parser as well as direct fragment insertion", async () => {
  const editor = createPlateEditor({
    plugins: noteEditorPlugins,
    value: [{ type: "p", children: [{ text: "Start" }] }],
  });
  editor.tf.select({ path: [0, 0], offset: 5 });
  let copied = false;
  editor.setOption(MediaPastePlugin, "importFragment", async (fragment) => {
    copied = true;
    return remapAssetIds(fragment, (id) => `copy-${id}`);
  });
  const encoded = btoa(encodeURIComponent(JSON.stringify(video)));
  editor.tf.insertData({
    getData: (type: string) =>
      type === "application/x-slate-fragment" ? encoded : "",
    files: [],
  } as unknown as DataTransfer);
  await Promise.resolve();
  expect(copied).toBe(true);
  expect(editor.api.string([])).toBe("Start");
  expect(collectAssetIds(editor.children)).toEqual([
    "copy-movie",
    "copy-poster",
  ]);
});
