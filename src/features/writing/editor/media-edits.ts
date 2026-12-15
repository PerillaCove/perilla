/**
 * Where an uploaded picture lands in the document. The cover is a singleton:
 * placing one either claims the top of the writing or takes over the
 * existing cover node in place (normalization separately hoists and dedupes
 * covers — writing-document.ts).
 */

import type { Path, SlateEditor, TElement } from "platejs";
import { insertWritingBlock } from "./block-edits";
import {
  coverBlockFor,
  galleryItemFor,
  imageGalleryBlockFor,
  mediaBlockFor,
  type UploadedMedia,
} from "./media-rules";
import type {
  ImageElement,
  ImageGalleryElement,
  ImageGalleryItem,
  WritingValue,
} from "./writing-types";

export const placeCover = (
  editor: SlateEditor,
  asset: { id: string; originalFilename: string | null },
) => {
  const existing = editor.children.findIndex(
    (node) => (node as { type?: string }).type === "cover",
  );
  const cover = coverBlockFor({
    assetId: asset.id,
    filename: asset.originalFilename,
  });
  if (existing === -1) {
    editor.tf.insertNodes(cover as never, { at: [0] });
  } else {
    // One operation, one undo step: the old picture's alt and caption die
    // with it (an undefined prop value unsets the key) — prose written for
    // one picture never ships under another.
    editor.tf.setNodes(
      { assetId: cover.assetId, alt: cover.alt, caption: undefined } as never,
      { at: [existing] },
    );
  }
};

/** Body objects share the cursor placement and continuation contract. */
export const insertMediaBlock = (editor: SlateEditor, media: UploadedMedia) => {
  insertWritingBlock(editor, mediaBlockFor(media));
};

/** Multiple chosen stills land as one void at the retained editor selection. */
export const insertImageGallery = (
  editor: SlateEditor,
  media: UploadedMedia[],
) => {
  const gallery = imageGalleryBlockFor(media);
  if (gallery) insertWritingBlock(editor, gallery);
};

export const adjacentImageRangeAt = (
  value: WritingValue,
  index: number,
): { start: number; end: number } | null => {
  if (index < 0 || value[index]?.type !== "image") return null;
  let start = index;
  let end = index;
  while (start > 0 && value[start - 1]?.type === "image") start -= 1;
  while (end + 1 < value.length && value[end + 1]?.type === "image") end += 1;
  return end > start ? { start, end } : null;
};

const galleryItemFromImage = (image: ImageElement): ImageGalleryItem => ({
  assetId: image.assetId,
  alt: image.alt,
  ...(typeof image.caption === "string" ? { caption: image.caption } : {}),
  ...(typeof image.width === "number" ? { width: image.width } : {}),
});

const imageFromGalleryItem = (item: ImageGalleryItem): ImageElement => ({
  type: "image",
  ...item,
  children: [{ text: "" }],
});

/** The complete contiguous run is one reversible history action. */
export const groupAdjacentImages = (
  editor: SlateEditor,
  index: number,
): boolean => {
  const value = editor.children as WritingValue;
  const range = adjacentImageRangeAt(value, index);
  if (!range) return false;
  const images = value.slice(range.start, range.end + 1) as ImageElement[];
  const gallery: ImageGalleryElement = {
    type: "image_gallery",
    items: images.map(galleryItemFromImage),
    children: [{ text: "" }],
  };
  editor.tf.withMerging(() => {
    editor.tf.withoutNormalizing(() => {
      editor.tf.replaceNodes(gallery as never, { at: [range.start] });
      for (let cursor = range.end; cursor > range.start; cursor -= 1) {
        editor.tf.removeNodes({ at: [cursor] });
      }
    });
  });
  return true;
};

export const separateImageGallery = (editor: SlateEditor, at: Path) => {
  const entry = editor.api.node(at);
  const gallery = entry?.[0] as ImageGalleryElement | undefined;
  if (!gallery || gallery.type !== "image_gallery") return;
  editor.tf.replaceNodes(gallery.items.map(imageFromGalleryItem) as never, {
    at,
  });
};

export const appendImageGalleryItems = (
  editor: SlateEditor,
  element: TElement,
  media: UploadedMedia[],
) => {
  const at = editor.api.findPath(element);
  const gallery = element as ImageGalleryElement;
  if (!at || gallery.type !== "image_gallery") return false;
  editor.tf.setNodes(
    { items: [...gallery.items, ...media.map(galleryItemFor)] } as never,
    { at },
  );
  return true;
};

export const moveImageGalleryItem = (
  editor: SlateEditor,
  element: TElement,
  index: number,
  delta: -1 | 1,
) => {
  const at = editor.api.findPath(element);
  const gallery = element as ImageGalleryElement;
  const nextIndex = index + delta;
  if (
    !at ||
    gallery.type !== "image_gallery" ||
    nextIndex < 0 ||
    nextIndex >= gallery.items.length
  )
    return;
  const items = [...gallery.items];
  [items[index], items[nextIndex]] = [items[nextIndex], items[index]];
  editor.tf.setNodes({ items } as never, { at });
};

export const removeImageGalleryItem = (
  editor: SlateEditor,
  element: TElement,
  index: number,
) => {
  const at = editor.api.findPath(element);
  const gallery = element as ImageGalleryElement;
  if (!at || gallery.type !== "image_gallery") return;
  const items = gallery.items.filter((_, itemIndex) => itemIndex !== index);
  if (items.length === 0) {
    editor.tf.removeNodes({ at });
    return;
  }
  editor.tf.setNodes({ items } as never, { at });
};
