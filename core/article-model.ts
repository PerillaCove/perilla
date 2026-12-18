/**
 * Pure derivations over a writing document that both rendering surfaces need:
 * heading anchor ids, referenced asset ids, and the public asset path.
 * Single source — the publish-time SSR bundle and the reader import this.
 */

import type {
  OutgoingReferenceLookup,
  ResolvedOutgoingReference,
  AuthoredConnectionReference,
  HeadingAnchor,
  WritingLinkTarget,
  PublishedWritingDirectoryEntry,
} from "@perilla/host/contracts";
import { lockedWritingLinkReferenceId } from "@perilla/host/contracts";
import type {
  EditorElement,
  EditorInline,
  HeadingElement,
  ListElement,
  ListItemElement,
  WritingValue,
  WritingDocumentV1,
} from "./editor/writing-types";
import {
  authoredConnectionTargetsOf,
  connectionOriginAnchor,
  getInlineText,
  isEditorText,
  isHeadingType,
  isListElement,
  visitListContent,
  visitTableParagraphs,
} from "./editor/writing-document";
import { visitConnectionOccurrences } from "./editor/connection-occurrences";
import { headingPreviewImageAssetIds } from "./preview-image";
export { collectAssetIds } from "./asset-references";
import {
  canonicalWritingPageUrl,
  writingPageFromUrl,
} from "@perilla/host/writing-page-url";

export type {
  ResolvedOutgoingReference,
  AuthoredConnectionReference,
  HeadingAnchor,
  WritingLinkTarget,
} from "@perilla/host/contracts";

/** Public targets use writing/heading identity; private documents use their
 * normalized occurrence IDs without exposing private writing IDs in artifacts. */
export const outgoingReferenceIndex = (
  references: ResolvedOutgoingReference[] | undefined,
  writings: PublishedWritingDirectoryEntry[] = [],
  scope: "public" | "private" = "public",
) => {
  const byTarget = new Map<string, ResolvedOutgoingReference>();
  const byReferenceId = new Map<string, ResolvedOutgoingReference>();
  const ambiguousReferences = new Set<string>();
  const lockedByWriting = new Map<string, ResolvedOutgoingReference>();
  const targetKey = (slug: string, blockId: string | null) =>
    JSON.stringify([slug, blockId]);
  const aliases = new Map(
    writings.map((writing) => [writing.slug, writing.aliases ?? []]),
  );
  for (const entry of references ?? []) {
    for (const slug of [entry.slug, ...(aliases.get(entry.slug) ?? [])]) {
      const key = targetKey(slug, entry.blockId);
      if (entry.previewImageUrl || !byTarget.get(key)?.previewImageUrl)
        byTarget.set(key, entry);
      if (entry.access === "locked") lockedByWriting.set(slug, entry);
    }
    if (!entry.referenceId || ambiguousReferences.has(entry.referenceId))
      continue;
    const previous = byReferenceId.get(entry.referenceId);
    if (
      previous &&
      (previous.slug !== entry.slug || previous.blockId !== entry.blockId)
    ) {
      byReferenceId.delete(entry.referenceId);
      ambiguousReferences.add(entry.referenceId);
    } else byReferenceId.set(entry.referenceId, entry);
  }
  return {
    byTarget,
    byReferenceId,
    resolve: (reference: AuthoredConnectionReference) => {
      const occurrence = byReferenceId.get(reference.referenceId);
      if (scope === "private") return occurrence;
      const target =
        byTarget.get(
          targetKey(reference.targetNoteId, reference.targetBlockId),
        ) ?? lockedByWriting.get(reference.targetNoteId);
      // A link and an excerpt can carry different metadata for the same destination.
      return occurrence &&
        occurrence.slug === target?.slug &&
        occurrence.blockId === target.blockId &&
        occurrence.access === target.access
        ? occurrence
        : target;
    },
  };
};
export type OutgoingReferenceIndex = ReturnType<typeof outgoingReferenceIndex>;

export const outgoingReferenceHref = (reference: ResolvedOutgoingReference) =>
  `/writing/${reference.slug}/${reference.anchor ? `#${reference.anchor}` : ""}`;

/**
 * The distinct references a writing makes into other notes — what publishing
 * must resolve before the page can link across. Same-note references resolve
 * by anchor and are not collected.
 */
export const collectOutgoingCrossWritingReferences = (
  value: WritingValue,
  selfNoteId: string,
): OutgoingReferenceLookup[] => {
  const seen = new Set<string>();
  const references: OutgoingReferenceLookup[] = [];
  visitConnectionOccurrences(value, (occurrence) => {
    if (occurrence.origin !== "reference") return;
    const connection = occurrence.target;
    if (connection.targetNoteId === selfNoteId) return;
    const key = `${connection.targetNoteId}:${connection.referenceId}`;
    if (seen.has(key)) return;
    seen.add(key);
    const block = value[occurrence.referencePath[0]];
    references.push({
      ...(block?.type === "connection_card"
        ? { presentation: block.presentation ?? "card" }
        : {}),
      referenceId: connection.referenceId,
      targetNoteId: connection.targetNoteId,
      targetBlockId: connection.targetBlockId,
    });
  });
  return references;
};

/**
 * The document allowed into the public data artifact. Resolved references
 * carry only public slugs; unresolved references unwrap to their words. The
 * source document remains untouched and keeps its private semantic identity.
 * Authored link words belong to the source; target access restricts destinations,
 * not the prose the author chose to publish.
 */
export const projectPublishedDocument = (
  value: WritingValue,
  selfNoteId: string,
  slug: string,
  crossReferences: ResolvedOutgoingReference[],
): WritingDocumentV1 => {
  const resolved = outgoingReferenceIndex(crossReferences, [], "private");
  const lockedPages = new Map(
    crossReferences
      .filter((ref) => ref.access === "locked")
      .map((ref) => [ref.slug, ref]),
  );
  const resolvedConnection = resolved.resolve;
  const projectConnection = (
    connection: AuthoredConnectionReference,
  ): AuthoredConnectionReference | null => {
    const local = connection.targetNoteId === selfNoteId;
    const cross = resolvedConnection(connection);
    if (!local && !cross) return null;
    return {
      ...connection,
      targetNoteId: local ? slug : (cross?.slug ?? slug),
      ...(!local && cross?.access === "locked" ? { targetBlockId: null } : {}),
    };
  };
  const projectChildren = (
    children: EditorInline[],
    path: number[],
  ): EditorInline[] => {
    const projected: EditorInline[] = [];
    for (const [childIndex, child] of children.entries()) {
      const publicAnchor = connectionOriginAnchor([...path, childIndex]);
      if (isEditorText(child)) {
        projected.push(child);
        continue;
      }
      if (child.type !== "internal_reference") {
        const page =
          child.type === "external_link" ? writingPageFromUrl(child.url) : null;
        const locked =
          page &&
          (resolved.byReferenceId.get(
            lockedWritingLinkReferenceId(page.slug),
          ) ??
            lockedPages.get(page.slug));
        projected.push(
          child.type === "external_link" && page
            ? {
                ...child,
                ...(locked
                  ? {
                      url: canonicalWritingPageUrl(`/writing/${locked.slug}/`)!,
                    }
                  : {}),
                publicAnchor: publicAnchor ?? undefined,
              }
            : child,
        );
        continue;
      }
      const connection = authoredConnectionTargetsOf(child)[0];
      const projectedConnection = connection
        ? projectConnection(connection)
        : null;
      if (!projectedConnection) {
        projected.push(...child.children);
        continue;
      }
      projected.push({
        ...child,
        connections: [projectedConnection],
        publicAnchor: publicAnchor ?? undefined,
      });
    }
    return projected;
  };
  const projectList = (list: ListElement, path: number[]): ListElement => ({
    ...list,
    children: list.children.map((item, itemIndex): ListItemElement => ({
      ...item,
      children: item.children.map((child, childIndex) =>
        child.type === "lic"
          ? {
              ...child,
              children: projectChildren(child.children, [
                ...path,
                itemIndex,
                childIndex,
              ]),
            }
          : projectList(child, [...path, itemIndex, childIndex]),
      ) as ListItemElement["children"],
    })),
  });
  const projected = value.map((node, blockIndex): EditorElement => {
    if (node.type === "connection_card") {
      const target = projectConnection(node.connections[0]);
      return target
        ? {
            ...node,
            connections: [target],
            publicAnchor: connectionOriginAnchor([blockIndex])!,
          }
        : { type: "p", children: [{ text: "" }] };
    }
    if (node.type === "table")
      return {
        ...node,
        children: node.children.map((row, r) => ({
          ...row,
          children: row.children.map((cell, c) => ({
            ...cell,
            children: cell.children.map((p, i) => ({
              ...p,
              children: projectChildren(p.children, [blockIndex, r, c, i]),
            })),
          })),
        })),
      };
    if (isListElement(node)) {
      return projectList(node, [blockIndex]);
    }
    if (isHeadingType(node.type)) {
      const headingNode = node as HeadingElement;
      const heading = { ...headingNode };
      delete heading.connections;
      const connections = (headingNode.connections ?? []).flatMap(
        (connection) => {
          const projectedConnection = projectConnection(connection);
          return projectedConnection ? [projectedConnection] : [];
        },
      );
      return {
        ...heading,
        ...(connections.length ? { connections } : {}),
        children: projectChildren(node.children, [blockIndex]),
      } as EditorElement;
    }
    if (node.type === "p") {
      return {
        ...node,
        children: projectChildren(node.children, [blockIndex]),
      } as EditorElement;
    }
    return node;
  });
  return { schemaVersion: 1, value: projected };
};

/**
 * Whole-page hyperlinks also need resolution so locked aliases use the
 * current public address without exposing private destination fragments.
 */
export const collectWritingLinkTargets = (
  value: WritingValue,
): WritingLinkTarget[] => {
  const seen = new Set<string>();
  const targets: WritingLinkTarget[] = [];
  visitConnectionOccurrences(value, (occurrence) => {
    if (occurrence.origin !== "link") return;
    const page = writingPageFromUrl(occurrence.target.url);
    if (!page) return;
    const key = `${page.slug}#${page.anchor}`;
    if (seen.has(key)) return;
    seen.add(key);
    targets.push({ slug: page.slug, anchor: page.anchor });
  });
  return targets;
};

export const publicAssetPath = (assetId: string) =>
  `/writing/_assets/${assetId}`;

/**
 * Whether the document contains any mathematics — what decides if a surface
 * must provide the KaTeX stylesheet (equation-stylesheet.ts) before the
 * article can render its equations.
 */
export const documentHasEquations = (value: WritingValue): boolean => {
  const inlineHasEquation = (children: EditorInline[]): boolean =>
    children.some(
      (child) => !isEditorText(child) && child.type === "inline_equation",
    );
  return value.some((node) => {
    if (node.type === "equation") return true;
    if (node.type === "table" || isListElement(node)) {
      let found = false;
      const check = (content: { children: EditorInline[] }) => {
        found ||= inlineHasEquation(content.children);
      };
      if (node.type === "table") visitTableParagraphs(node, [], check);
      else visitListContent(node, [], check);
      return found;
    }
    return inlineHasEquation(node.children as EditorInline[]);
  });
};

/**
 * Published deep links depend on this spelling; changes would break existing
 * addresses even when the heading's words stay the same.
 */
export const headingAnchorSlug = (text: string): string =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['‘’]/g, "")
    .replace(/[^a-z0-9 _-]+/g, " ")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

export const slugFromTitle = (title: string): string => {
  const slug = headingAnchorSlug(title).slice(0, 200).replace(/-$/, "");
  return slug || "untitled";
};

const uniqueAnchor = (base: string, used: Set<string>): string => {
  let anchor = base || "section";
  let counter = 2;
  while (used.has(anchor)) {
    anchor = `${base || "section"}-${counter}`;
    counter += 1;
  }
  used.add(anchor);
  return anchor;
};

export const computeHeadingAnchors = (
  value: WritingValue,
  /**
   * The writing's title, which the article renders as its `<h1>`. Passing it
   * reserves that anchor first, so a body heading repeating the title gets
   * `-2` rather than colliding with the page's own top anchor.
   */
  title?: string,
): HeadingAnchor[] => {
  const used = new Set<string>();
  const titleAnchor = title ? headingAnchorSlug(title) : "";
  if (titleAnchor) used.add(titleAnchor);
  const anchors: HeadingAnchor[] = [];
  for (const node of value) {
    if (!isHeadingType(node.type)) continue;
    const blockId = typeof node.blockId === "string" ? node.blockId : "";
    const text = getInlineText(node.children as EditorInline[]).trim();
    if (!blockId || !text) continue;
    anchors.push({
      blockId,
      level: Number(node.type.slice(1)),
      anchor: uniqueAnchor(headingAnchorSlug(text), used),
      text,
    });
  }
  return anchors;
};

/** Compact section images are derived for saved metadata, not ordinary rendering. */
export const computeHeadingPreviewAnchors = (
  value: WritingValue,
  title?: string,
): HeadingAnchor[] => {
  const images = headingPreviewImageAssetIds(value);
  return computeHeadingAnchors(value, title).map((heading) => ({
    ...heading,
    previewImageAssetId: images.get(heading.blockId) ?? null,
  }));
};

/** The anchor of the title heading the article renders as its `<h1>`. */
export const titleAnchorId = (title: string): string =>
  headingAnchorSlug(title);

export const anchorsByBlockId = (anchors: HeadingAnchor[]) =>
  new Map(anchors.map((entry) => [entry.blockId, entry.anchor]));
