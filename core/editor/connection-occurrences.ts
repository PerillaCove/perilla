import type {
  AuthoredConnectionReference,
  ConnectionCardElement,
  EditorInline,
  ExternalLinkElement,
  HeadingElement,
  InternalReferenceElement,
  WritingValue,
} from "./writing-types";
import type { WritingConnectionOccurrence } from "@writing-system/host/contracts";
import {
  authoredConnectionTargetsOf,
  getInlineText,
  isConnectionOriginAnchor,
  isEditorText,
  isHeadingType,
  isListElement,
  visitListContent,
  visitTableParagraphs,
} from "./writing-document";

export type ConnectionOccurrenceSource = {
  blockId: string;
  text: string;
};

export type ConnectionOccurrence =
  | {
      origin: "reference";
      target: AuthoredConnectionReference;
      source: ConnectionOccurrenceSource | null;
      publicAnchor: string | null;
      referencePath: number[];
      label: string;
    }
  | {
      origin: "link";
      target: ExternalLinkElement;
      source: ConnectionOccurrenceSource | null;
      publicAnchor: string | null;
      referencePath: number[];
      label: string;
    };

const isInternalReference = (
  node: EditorInline,
): node is InternalReferenceElement =>
  !isEditorText(node) && node.type === "internal_reference";

const isExternalLink = (node: EditorInline): node is ExternalLinkElement =>
  !isEditorText(node) && node.type === "external_link";

/**
 * Visits every authored or link-derived connection occurrence in document
 * order. This is the one definition used by graph extraction and publishing
 * collection, including source attribution and exact document paths.
 */
export const visitConnectionOccurrences = (
  value: WritingValue,
  visit: (occurrence: ConnectionOccurrence) => void,
) => {
  let source: ConnectionOccurrenceSource | null = null;

  const visitReference = (
    node: InternalReferenceElement | ConnectionCardElement,
    referencePath: number[],
    label: string,
  ) => {
    const target = authoredConnectionTargetsOf(node)[0];
    if (!target) return;
    visit({
      origin: "reference",
      target,
      source,
      publicAnchor: isConnectionOriginAnchor(node.publicAnchor)
        ? node.publicAnchor
        : null,
      referencePath,
      label,
    });
  };

  value.forEach((node, blockIndex) => {
    if (isHeadingType(node.type)) {
      const heading = node as HeadingElement;
      source = {
        blockId: heading.blockId,
        text: getInlineText(heading.children),
      };
      for (const connection of heading.connections ?? []) {
        visit({
          origin: "reference",
          target: connection,
          source,
          publicAnchor: null,
          referencePath: [],
          label: source.text,
        });
      }
    }

    if (node.type === "connection_card") {
      visitReference(node, [blockIndex], "");
      return;
    }
    if (node.type === "image" || node.type === "embed") return;
    if (node.type === "divider" || node.type === "code_block") return;

    const collect = (children: EditorInline[], path: number[]) => {
      children.forEach((child, childIndex) => {
        if (isExternalLink(child)) {
          visit({
            origin: "link",
            target: child,
            source,
            publicAnchor: isConnectionOriginAnchor(child.publicAnchor)
              ? child.publicAnchor
              : null,
            referencePath: [...path, childIndex],
            label: getInlineText(child.children),
          });
          return;
        }
        if (isInternalReference(child))
          visitReference(
            child,
            [...path, childIndex],
            getInlineText(child.children),
          );
      });
    };

    if (node.type === "table") {
      visitTableParagraphs(node, [blockIndex], (p, path) =>
        collect(p.children, path),
      );
      return;
    }
    if (isListElement(node)) {
      visitListContent(node, [blockIndex], (content, path) =>
        collect(content.children, path),
      );
      return;
    }

    collect(node.children, [blockIndex]);
  });
};

export const collectConnectionOccurrences = (
  value: WritingValue,
): WritingConnectionOccurrence[] => {
  const occurrences: WritingConnectionOccurrence[] = [];
  const sourceBlocks = new Map(
    value.flatMap((node, index) =>
      isHeadingType(node.type)
        ? [[(node as HeadingElement).blockId, index] as const]
        : [],
    ),
  );
  visitConnectionOccurrences(value, (occurrence) =>
    occurrences.push({
      source: occurrence.source
        ? (sourceBlocks.get(occurrence.source.blockId) ?? null)
        : null,
      publicAnchor: occurrence.publicAnchor,
      referencePath: occurrence.referencePath,
      label: occurrence.referencePath.length === 0 ? null : occurrence.label,
      ...(occurrence.origin === "link"
        ? { origin: "link", target: { url: occurrence.target.url } }
        : { origin: "reference", target: occurrence.target }),
    }),
  );
  return occurrences;
};
