import type { WritingRecord } from "./contracts";

export type Settings = { title: string; slug: string; description: string };
export type Snapshot = Settings &
  Pick<WritingRecord, "id" | "document"> & { publishedAt: string };
export type Collection = { revision: number; pages: Snapshot[] };

// A publication keeps its last approved document until its own republish.
function openPublicationStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("writing-system-publications", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("collection");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
async function collection(next?: Collection) {
  const db = await openPublicationStore();
  try {
    return await new Promise<Collection>((resolve, reject) => {
      const tx = db.transaction("collection", next ? "readwrite" : "readonly");
      const store = tx.objectStore("collection");
      const request = store.get("current");
      let saved: Collection;
      request.onsuccess = () => {
        saved = request.result ?? { revision: 0, pages: [] };
        if (!next) return;
        if (saved.revision + 1 !== next.revision) {
          tx.abort();
          return;
        }
        store.put(next, "current");
      };
      tx.oncomplete = () => resolve(next ?? saved);
      tx.onabort = () =>
        reject(
          tx.error ??
            new Error(
              "This publication changed in another tab. Reload before publishing.",
            ),
        );
    });
  } finally {
    db.close();
  }
}
export const readPublications = () => collection();
export async function publish(
  current: Collection,
  note: WritingRecord,
  settings: Settings | null,
) {
  const pages = current.pages.filter((page) => page.id !== note.id);
  if (settings) {
    const slug = settings.slug.trim();
    const title = settings.title.trim();
    if (!title) throw new Error("Enter a title.");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 200)
      throw new Error(
        "Use lowercase letters, numbers and hyphens in the URL slug.",
      );
    if (pages.some((page) => page.slug === slug))
      throw new Error("Another island already uses that URL.");
    pages.unshift({
      id: note.id,
      document: note.document,
      slug,
      title,
      description: settings.description.trim(),
      publishedAt: new Date().toISOString(),
    });
  }
  const { buildSite, downloadSite } = await import("./export");
  const site = await buildSite(pages);
  const saved = await collection({ revision: current.revision + 1, pages });
  downloadSite(site);
  return saved;
}
