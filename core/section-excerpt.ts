import type {
  PublishedImages,
  ResolvedOutgoingReference,
} from "@perilla/host/contracts";
import type { EditorElement, WritingValue } from "./editor/writing-types";
import {
  hasVisibleInlineText,
  isHeadingElement,
} from "./editor/writing-document";
import { sectionEnd } from "./editor/heading-sections";

export type ExcerptSource = {
  value: WritingValue;
  title: string;
  slug?: string;
  images?: PublishedImages;
  crossReferences?: ResolvedOutgoingReference[];
};

export type LoadExcerpt = (
  id: string,
  signal: AbortSignal,
) => Promise<ExcerptSource | null>;

// The index belongs to a particular source revision, never to a slug or label.
const indexes = new WeakMap<WritingValue, Map<string, number>>();

const blank = (node: EditorElement) =>
  node.type === "p" && !hasVisibleInlineText(node.children);

export function excerptSection(value: WritingValue, blockId: string) {
  let index = indexes.get(value);
  if (!index) {
    index = new Map();
    for (const [i, node] of value.entries())
      if (isHeadingElement(node)) index.set(node.blockId, i);
    indexes.set(value, index);
  }
  const start = index.get(blockId);
  if (start === undefined) return null;
  const heading = value[start];
  if (!isHeadingElement(heading)) return null;
  let end = sectionEnd(value, start);
  let first = start + 1;
  while (first < end && blank(value[first])) first++;
  while (end > first && blank(value[end - 1])) end--;
  const body = value.slice(first, end);
  // Keep a leading subheading or recording with the passage it introduces.
  const opening = body.findIndex(
    (node) =>
      !blank(node) &&
      !isHeadingElement(node) &&
      node.type !== "audio" &&
      node.type !== "divider",
  );
  return {
    heading,
    body,
    openingLength: opening < 0 ? body.length : opening + 1,
  };
}
