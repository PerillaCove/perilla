import { renderToStaticMarkup } from "react-dom/server";
import { strToU8, unzipSync, zipSync } from "fflate";
import type { Snapshot } from "./publisher";
import type { PublishedIncomingConnection } from "./contracts";
import { preparePublication } from "./publication";
import { readFile } from "./library";
import { fileMediaType } from "@writing-system/core/editor/media-rules";
import {
  extractPublishedConnections,
  snapshotOutgoingConnections,
} from "@writing-system/core/published-connections";
import { ReaderApp } from "./reader/ReaderApp";
import { IslandCardContent } from "@writing-system/core/IslandCardContent";
import {
  StaticArticle,
  directoryEntry,
  worldData,
  type World,
  type Edition,
} from "./Reading";

const extensions = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/gif", "gif"],
  ["image/webp", "webp"],
  ["audio/mp4", "m4a"],
  ["audio/mpeg", "mp3"],
  ["audio/wav", "wav"],
  ["video/mp4", "mp4"],
]);
function html(title: string, content: string, data: Edition | World) {
  const safeTitle = renderToStaticMarkup(<title>{title}</title>);
  const description =
    "page" in data
      ? renderToStaticMarkup(
          <meta name="description" content={data.page.description} />,
        )
      : "";
  const state = `<div id="interactive" hidden></div><script type="application/json" id="edition">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script><script type="module" src="/reader.js"></script>`;
  return strToU8(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${safeTitle}${description}<link rel="stylesheet" href="/reader.css"></head><body><div id="static" class="writing-app">${content}</div>${state}</body></html>`,
  );
}

async function prepare(
  notes: Snapshot[],
  archive?: Record<string, Uint8Array>,
) {
  const { pages, assets } = preparePublication(
    notes,
    new Set(notes.map((note) => note.id)),
  );
  const files: Record<string, string> = {};
  for (const id of assets) {
    const file = await readFile(id);
    const ext = extensions.get(fileMediaType(file));
    if (!ext || !/^[a-zA-Z0-9_-]+$/.test(id))
      throw new Error("Unsupported media file.");
    const path = "media/" + id + "." + ext;
    if (archive) {
      files[id] = "/" + path;
      archive[path] = new Uint8Array(await file.arrayBuffer());
    } else files[id] = URL.createObjectURL(file);
  }
  const directory = pages.map((page) => directoryEntry(page, files));
  const reverse = new Map<string, PublishedIncomingConnection[]>();
  for (const page of pages) {
    const connections = extractPublishedConnections({
      ...page,
      writings: directory,
    });
    for (const { targetSlug, ...connection } of snapshotOutgoingConnections(
      connections,
    )) {
      const incoming = reverse.get(targetSlug) ?? [];
      incoming.push({
        ...connection,
        sourceSlug: page.slug,
        sourceTitle: page.title,
      });
      reverse.set(targetSlug, incoming);
    }
  }
  async function edition(page: Edition["page"]): Promise<Edition> {
    const diagrams: Edition["diagrams"] = [];
    for (const block of page.value) {
      if (block.type !== "diagram") continue;
      const { renderDiagram } = await import("@writing-system/core/diagram");
      diagrams.push([block.source, await renderDiagram(block.source)]);
    }
    return {
      page,
      directory,
      files,
      diagrams,
      incoming: reverse.get(page.slug) ?? [],
    };
  }
  return { pages, directory, edition };
}
export async function preview(notes: Snapshot[], slug: string) {
  const { pages, edition } = await prepare(notes);
  const page = pages.find((page) => page.slug === slug);
  if (!page) throw new Error("That island is not published.");
  return <ReaderApp edition={await edition(page)} />;
}
export async function buildSite(notes: Snapshot[]) {
  const response = await fetch("/reader.zip");
  if (!response.ok) throw new Error("Run the reader build before publishing.");
  const archive = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const { pages, directory, edition } = await prepare(notes, archive);
  archive["index.html"] = html(
    "Writings",
    renderToStaticMarkup(
      <main className="island-world">
        <header className="world-profile">
          <div className="world-heading">
            <h1>
              <strong>Writings</strong>
            </h1>
          </div>
        </header>
        <div className="world-islands" data-site-home="">
          {directory.map((entry) => (
            <article className="world-island" key={entry.slug}>
              <a href={"/writing/" + entry.slug + "/"}>
                <IslandCardContent
                  title={entry.title}
                  image={{ src: entry.previewImageUrl }}
                />
              </a>
              {entry.description && (
                <p className="world-description">{entry.description}</p>
              )}
            </article>
          ))}
        </div>
      </main>,
    ),
    worldData(pages, directory),
  );
  for (const page of pages) {
    const content = await edition(page);
    archive["writing/" + page.slug + "/index.html"] = html(
      page.title,
      renderToStaticMarkup(<StaticArticle edition={content} />),
      content,
    );
  }
  return zipSync(archive, { level: 1 });
}
export function downloadSite(bytes: Uint8Array) {
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], { type: "application/zip" }),
  );
  const link = document.createElement("a");
  link.download = "writings.zip";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
