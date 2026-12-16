import type {
  HeadingElement,
  HeadingIndexEntry,
  HeadingLevel,
  WritingValue,
} from "./writing-types";
import { getInlineText, isHeadingType } from "./writing-document";

export const getHeadingLevel = (type: string): HeadingLevel =>
  Number(type.slice(1)) as HeadingLevel;

export const buildHeadingIndex = (
  noteId: string,
  value: WritingValue,
): HeadingIndexEntry[] =>
  value.flatMap((node, index) => {
    if (!isHeadingType(node.type)) return [];
    const heading = node as HeadingElement;
    const level = getHeadingLevel(heading.type);
    const text = getInlineText(heading.children).trim() || "Untitled heading";
    return [
      {
        noteId,
        blockId: heading.blockId,
        level,
        // h5/h6 render uppercase everywhere (writing.css), so the derived
        // views — graph, panel, picker — say their names the same way.
        text: level >= 5 ? text.toUpperCase() : text,
        path: [index],
      },
    ];
  });

export const headingIndexByBlockId = (headings: HeadingIndexEntry[]) =>
  new Map(headings.map((heading) => [heading.blockId, heading]));
