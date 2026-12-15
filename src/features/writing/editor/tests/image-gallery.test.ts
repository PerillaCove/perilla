// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createSlateEditor } from "platejs";
import { collectAssetIds } from "../../article-model";
import {
  extractPlainText,
  normalizeWritingDocument,
} from "../writing-document";
import {
  adjacentImageRangeAt,
  groupAdjacentImages,
  insertImageGallery,
  removeImageGalleryItem,
  separateImageGallery,
} from "../media-edits";

const paragraph = (text: string) => ({ type: "p", children: [{ text }] });
const image = (
  assetId: string,
  options: { alt?: string; caption?: string; width?: number } = {},
) => ({
  type: "image",
  assetId,
  alt: options.alt ?? assetId,
  ...(options.caption ? { caption: options.caption } : {}),
  ...(options.width ? { width: options.width } : {}),
  children: [{ text: "" }],
});

describe("image gallery documents", () => {
  it("normalizes an ordered gallery and drops malformed items", () => {
    const document = normalizeWritingDocument({
      schemaVersion: 1,
      value: [
        {
          type: "image_gallery",
          items: [
            { assetId: "asset-1", alt: "First", width: 420 },
            { assetId: "", alt: "Missing" },
            { assetId: "asset-2", alt: 42, caption: "Second caption" },
          ],
          children: [{ text: "not persisted" }],
        },
      ],
    });

    expect(document.value).toEqual([
      {
        type: "image_gallery",
        items: [
          { assetId: "asset-1", alt: "First", width: 420 },
          { assetId: "asset-2", alt: "42", caption: "Second caption" },
        ],
        children: [{ text: "" }],
      },
    ]);
  });

  it("preserves an explicitly authored one-image gallery", () => {
    const document = normalizeWritingDocument({
      value: [
        {
          type: "image_gallery",
          items: [{ assetId: "asset-1", alt: "Only", caption: "Caption" }],
          children: [{ text: "" }],
        },
      ],
    });

    expect(document.value).toEqual([
      {
        type: "image_gallery",
        items: [{ assetId: "asset-1", alt: "Only", caption: "Caption" }],
        children: [{ text: "" }],
      },
    ]);
  });

  it("collects every gallery asset and includes its words in derived text", () => {
    const value = normalizeWritingDocument({
      value: [
        {
          type: "image_gallery",
          items: [
            { assetId: "asset-1", alt: "Morning bowl" },
            {
              assetId: "asset-2",
              alt: "Noodles",
              caption: "Lunch in Chiang Mai",
            },
            { assetId: "asset-1", alt: "Duplicate asset" },
          ],
          children: [{ text: "" }],
        },
      ],
    }).value;

    expect(collectAssetIds(value)).toEqual(["asset-1", "asset-2"]);
    expect(extractPlainText(value)).toBe(
      "Morning bowl\nNoodles Lunch in Chiang Mai\nDuplicate asset",
    );
  });
});

describe("image gallery edits", () => {
  it("combines the complete adjacent image run and separates it losslessly", () => {
    const editor = createSlateEditor({
      value: [
        paragraph("Above"),
        image("asset-1", { alt: "First", caption: "One", width: 360 }),
        image("asset-2", { alt: "Second" }),
        image("asset-3", { alt: "Third", width: 520 }),
        paragraph("Below"),
      ] as never,
    });

    expect(adjacentImageRangeAt(editor.children as never, 2)).toEqual({
      start: 1,
      end: 3,
    });
    expect(groupAdjacentImages(editor, 2)).toBe(true);
    expect(editor.children).toEqual([
      paragraph("Above"),
      {
        type: "image_gallery",
        items: [
          { assetId: "asset-1", alt: "First", caption: "One", width: 360 },
          { assetId: "asset-2", alt: "Second" },
          { assetId: "asset-3", alt: "Third", width: 520 },
        ],
        children: [{ text: "" }],
      },
      paragraph("Below"),
    ]);

    separateImageGallery(editor, [1]);
    expect(editor.children).toEqual([
      paragraph("Above"),
      image("asset-1", { alt: "First", caption: "One", width: 360 }),
      image("asset-2", { alt: "Second" }),
      image("asset-3", { alt: "Third", width: 520 }),
      paragraph("Below"),
    ]);
  });

  it("inserts one gallery for a multi-image selection at the caret", () => {
    const editor = createSlateEditor({
      value: [paragraph("Above"), paragraph("")] as never,
    });
    editor.tf.select({ path: [1, 0], offset: 0 });

    insertImageGallery(editor, [
      {
        assetId: "asset-1",
        mimeType: "image/webp",
        filename: "one.webp",
      },
      {
        assetId: "asset-2",
        mimeType: "image/jpeg",
        filename: "two.jpg",
      },
    ]);

    expect(editor.children).toEqual([
      paragraph("Above"),
      {
        type: "image_gallery",
        items: [
          { assetId: "asset-1", alt: "" },
          { assetId: "asset-2", alt: "" },
        ],
        children: [{ text: "" }],
      },
      paragraph(""),
    ]);
    expect(editor.selection).toEqual({
      anchor: { path: [2, 0], offset: 0 },
      focus: { path: [2, 0], offset: 0 },
    });
  });

  it("keeps carousel intent when only one image is selected", () => {
    const editor = createSlateEditor({ value: [paragraph("")] as never });
    editor.tf.select({ path: [0, 0], offset: 0 });

    insertImageGallery(editor, [
      {
        assetId: "asset-1",
        mimeType: "image/webp",
        filename: "one.webp",
      },
    ]);

    expect(editor.children).toEqual([
      {
        type: "image_gallery",
        items: [{ assetId: "asset-1", alt: "" }],
        children: [{ text: "" }],
      },
      paragraph(""),
    ]);
    expect(editor.selection).toEqual({
      anchor: { path: [1, 0], offset: 0 },
      focus: { path: [1, 0], offset: 0 },
    });
  });

  it("stays a gallery when removing down to one image", () => {
    const editor = createSlateEditor({
      value: [
        {
          type: "image_gallery",
          items: [
            { assetId: "asset-1", alt: "First" },
            { assetId: "asset-2", alt: "Second" },
          ],
          children: [{ text: "" }],
        },
      ] as never,
    });
    const gallery = editor.children[0];

    removeImageGalleryItem(editor, gallery, 1);

    expect(editor.children).toEqual([
      {
        type: "image_gallery",
        items: [{ assetId: "asset-1", alt: "First" }],
        children: [{ text: "" }],
      },
    ]);
  });
});
