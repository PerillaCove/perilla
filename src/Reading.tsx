import type { Page } from "./publication";
import type { DiagramImage } from "@writing-system/core/diagram";
import type { PublishedIncomingConnection } from "./contracts";
import { WritingArticle } from "@writing-system/core/WritingArticle";
import { PublishedDiagrams } from "@writing-system/core/WritingDiagram";
import { previewImageAssetId } from "@writing-system/core/preview-image";
import { computeHeadingAnchors } from "@writing-system/core/article-model";
import { extractPlainText } from "@writing-system/core/editor/writing-document";

export function directoryEntry(page: Page, files: Record<string, string>) {
  const imageId = previewImageAssetId(page.value);
  return {
    title: page.title,
    slug: page.slug,
    headingAnchors: computeHeadingAnchors(page.value, page.title),
    description: page.description,
    publishedAt: page.publishedAt,
    isPaid: false,
    previewImageUrl: imageId ? files[imageId] : undefined,
  };
}
export type DirectoryEntry = ReturnType<typeof directoryEntry>;
export type Edition = {
  page: Page;
  directory: DirectoryEntry[];
  incoming: PublishedIncomingConnection[];
  files: Record<string, string>;
  diagrams: [string, DiagramImage][];
};
export function worldData(pages: Page[], directory: DirectoryEntry[]) {
  return {
    directory,
    corpus: pages.map(
      (page) => [page.slug, extractPlainText(page.value)] as [string, string],
    ),
  };
}
export type World = ReturnType<typeof worldData>;
export function StaticArticle({ edition }: { edition: Edition }) {
  const { page, directory, files, diagrams } = edition;
  return (
    <main className="writing-column">
      <a href="/" className="mb-6 block text-sm">
        Writings
      </a>
      <PublishedDiagrams.Provider value={new Map(diagrams)}>
        <WritingArticle
          title={page.title}
          value={page.value}
          source={{ kind: "published", id: page.slug }}
          assetUrl={(id) => files[id]}
          writings={directory}
          crossReferences={page.crossReferences}
        />
      </PublishedDiagrams.Provider>
    </main>
  );
}
