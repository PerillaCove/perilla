import type { WritingRecord, ResolvedOutgoingReference } from "./contracts";
import {
  collectAssetIds,
  collectOutgoingCrossWritingReferences,
  computeHeadingAnchors,
  projectPublishedDocument,
  slugFromTitle,
} from "@writing-system/core/article-model";
import { LABELS } from "./features/writing/user-facing-labels";
import {
  normalizeWritingDocument,
  isRecord,
  WRITING_DOCUMENT_SCHEMA_VERSION,
} from "@writing-system/core/editor/writing-document";
import {
  getEmbedDefinition,
  normalizeEmbedProps,
} from "@writing-system/core/embed-registry";

// Refuse an incompatible draft before normalization can drop a block and autosave it.
export function checkDocument(document: unknown) {
  if (
    isRecord(document) &&
    "schemaVersion" in document &&
    document.schemaVersion !== WRITING_DOCUMENT_SCHEMA_VERSION
  )
    throw new Error(
      "Unsupported document version. Open this library in a compatible editor.",
    );
  const blocks =
    isRecord(document) && !Array.isArray(document) ? document.value : document;
  if (!Array.isArray(blocks)) throw new Error("Unknown document format");
  for (const block of blocks) {
    if (block?.type !== "embed") continue;
    const definition = getEmbedDefinition(block.component);
    if (!definition || !normalizeEmbedProps(definition, block.props))
      throw new Error(
        "Unsupported embed. The original draft was left untouched.",
      );
  }
  const { value } = normalizeWritingDocument(document);
  if (
    value.length !== blocks.length ||
    value.some(
      (node, i) =>
        node.type !== (blocks[i]?.type === "h1" ? "h2" : blocks[i]?.type),
    )
  )
    throw new Error(
      "Unsupported block. The original draft was left untouched.",
    );
  return value;
}

type Draft = Pick<WritingRecord, "id" | "title" | "document"> & {
  slug?: string;
  description?: string;
  publishedAt?: string;
};
export function preparePublication(
  drafts: Draft[],
  selected: ReadonlySet<string>,
) {
  const used = new Set<string>();
  const articles = new Map(
    drafts
      .filter((d) => selected.has(d.id))
      .map((draft) => {
        const title = draft.title.trim() || LABELS.untitled;
        const base = draft.slug ?? slugFromTitle(title);
        let slug = base;
        for (let suffix = 2; used.has(slug); suffix++)
          slug = base + "-" + suffix;
        used.add(slug);
        const value = checkDocument(draft.document);
        return [
          draft.id,
          {
            slug,
            title,
            value,
            description: draft.description ?? "",
            publishedAt: draft.publishedAt ?? "",
            headings: computeHeadingAnchors(value, title),
          },
        ] as const;
      }),
  );
  const assets = new Set<string>();
  const pages = Array.from(articles, ([id, article]) => {
    const { slug, title } = article;
    const crossReferences: ResolvedOutgoingReference[] = [];
    for (const link of collectOutgoingCrossWritingReferences(
      article.value,
      id,
    )) {
      const target = articles.get(link.targetNoteId);
      if (!target) continue;
      const heading = target.headings.find(
        (h) => h.blockId === link.targetBlockId,
      );
      if (link.targetBlockId && !heading) continue;
      crossReferences.push({
        access: "readable",
        referenceId: link.referenceId,
        slug: target.slug,
        noteTitle: target.title,
        blockId: link.targetBlockId,
        anchor: heading?.anchor ?? null,
        headingText: heading?.text ?? null,
      });
    }
    const { value } = projectPublishedDocument(
      article.value,
      id,
      slug,
      crossReferences,
    );
    for (const asset of collectAssetIds(value)) assets.add(asset);
    return {
      title,
      slug,
      value,
      crossReferences,
      description: article.description,
      publishedAt: article.publishedAt,
    };
  });
  return { pages, assets };
}
export type Page = ReturnType<typeof preparePublication>["pages"][number];
