import type { WritingValue } from "./editor/writing-types";
import { isHeadingType } from "./editor/writing-document";
import { getHeadingLevel } from "./editor/heading-index";

const imageAssetId = (node: WritingValue[number]): string | null =>
  node.type === "image_gallery"
    ? (node.items[0]?.assetId ?? null)
    : node.type === "image" || node.type === "cover"
      ? node.assetId
      : null;

/** Publishing and author previews choose the same cover, then first picture. */
export const previewImageAssetId = (value: WritingValue): string | null => {
  const image =
    value.find((node) => node.type === "cover") ??
    value.find(
      (node) => node.type === "image" || node.type === "image_gallery",
    );
  return image ? imageAssetId(image) : null;
};

/** The same section boundaries as collapsing: a section includes its subsections. */
export function headingPreviewImageAssetIds(value: WritingValue) {
  const images = new Map<string, string | null>();
  const open: { level: number; blockId: string }[] = [];
  for (const node of value) {
    if (isHeadingType(node.type)) {
      const level = getHeadingLevel(node.type);
      while (open.length && open[open.length - 1].level >= level) open.pop();
      const blockId = typeof node.blockId === "string" ? node.blockId : "";
      if (blockId) {
        images.set(blockId, null);
        open.push({ level, blockId });
      }
      continue;
    }
    const assetId = node.type !== "cover" ? imageAssetId(node) : null;
    if (!assetId) continue;
    // At most six open heading levels; the whole document is walked once.
    for (const heading of open)
      if (!images.get(heading.blockId)) images.set(heading.blockId, assetId);
  }
  return images;
}
