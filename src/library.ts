import type { WritingRecord } from "./contracts";
import type { WritingEditorServices } from "./features/writing/editor/editor-services";
import {
  fileMediaType,
  isAcceptedMediaType,
} from "@writing-system/core/editor/media-rules";
import { checkDocument } from "./publication";
import { extractPlainText } from "@writing-system/core/editor/writing-document";

export function createDraft(
  title = "",
  blocks: unknown = [{ type: "p", children: [{ text: "" }] }],
): WritingRecord {
  const value = checkDocument(blocks);
  return {
    id: crypto.randomUUID(),
    title,
    version: 1,
    document: { schemaVersion: 1, value },
    updatedAt: new Date().toISOString(),
    extractedText: extractPlainText(value),
  };
}

function examples() {
  const light = createDraft("The blue hour", [
    {
      type: "p",
      children: [
        {
          text: "After sunset, the water held the last of the light. On the opposite bank a single window switched on, then another.",
        },
      ],
    },
    { type: "h2", blockId: "shore", children: [{ text: "On the shore" }] },
    {
      type: "p",
      children: [
        {
          text: "A thin wavering line divided the reflected trees from the real ones. By the time I found my pencil it was gone.",
        },
      ],
    },
  ]);
  const walk = createDraft("Notes from the ferry", [
    {
      type: "p",
      children: [
        {
          text: "I started taking the slow boat home in September. The walk down to the dock was short enough to make the crossing feel like a small detour.",
        },
      ],
    },
    {
      type: "h2",
      blockId: "evening",
      children: [{ text: "An evening crossing" }],
    },
    {
      type: "p",
      children: [
        { text: "From the top deck, I watched " },
        {
          type: "internal_reference",
          connections: [
            {
              referenceId: crypto.randomUUID(),
              targetNoteId: light.id,
              targetBlockId: "shore",
            },
          ],
          children: [{ text: "the light change on the far shore" }],
        },
        { text: ". Nobody spoke until the engines slowed." },
      ],
    },
  ]);
  return [walk, light];
}
const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open("writing-system", 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    const drafts = db.createObjectStore("drafts", { keyPath: "id" });
    for (const draft of examples()) drafts.add(draft);
    db.createObjectStore("files");
  };
  request.onerror = () => reject(request.error);
  request.onsuccess = () => resolve(request.result);
});

// Check versions and commit in one transaction, including across tabs.
async function mutate(
  id: string,
  version: number | undefined,
  next: WritingRecord | null,
) {
  const db = await database;
  return new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction("drafts", "readwrite");
    const drafts = tx.objectStore("drafts");
    const request = drafts.get(id);
    let accepted = false;
    request.onsuccess = () => {
      if (request.result?.version !== version) return;
      accepted = true;
      if (next) drafts.put(next);
      else drafts.delete(id);
    };
    tx.oncomplete = () => resolve(accepted);
    tx.onabort = () => reject(tx.error);
  });
}
export async function readDrafts(): Promise<WritingRecord[]> {
  const db = await database;
  const drafts = await new Promise<WritingRecord[]>((resolve, reject) => {
    const r = db.transaction("drafts").objectStore("drafts").getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  for (const draft of drafts) checkDocument(draft.document);
  return drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export async function addDraft() {
  const note = createDraft();
  if (!(await mutate(note.id, undefined, note)))
    throw new Error("Could not create the draft.");
  return note;
}
export async function deleteDraft(draft: WritingRecord) {
  if (!(await mutate(draft.id, draft.version, null)))
    throw new Error(
      "This draft changed in another tab. Reload before deleting.",
    );
}

async function writeFile(id: string, file?: File) {
  const db = await database;
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    const store = tx.objectStore("files");
    if (file) store.add(file, id);
    else store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

export async function readFile(id: string): Promise<File> {
  const db = await database;
  return new Promise((resolve, reject) => {
    const r = db.transaction("files").objectStore("files").get(id);
    r.onsuccess = () =>
      r.result
        ? resolve(r.result)
        : reject(
            new Error("A media file is missing. Reattach it before exporting."),
          );
    r.onerror = () => reject(r.error);
  });
}

export function localServices() {
  const urls = new Map<string, Promise<string>>();
  const services: WritingEditorServices = {
    async save(
      id,
      { expectedVersion, title, document, extractedText, graphLayout },
    ) {
      checkDocument(document);
      const writing = {
        id,
        title,
        document,
        extractedText,
        graphLayout,
        version: expectedVersion + 1,
        updatedAt: new Date().toISOString(),
      };
      return (await mutate(id, expectedVersion, writing))
        ? { kind: "saved", writing }
        : { kind: "conflict" };
    },
    async resolveAsset(id) {
      let pending = urls.get(id);
      if (!pending) {
        pending = readFile(id).then((file) => URL.createObjectURL(file));
        urls.set(id, pending);
      }
      return { url: await pending };
    },
    media: {
      async upload(file) {
        const id = crypto.randomUUID();
        const detectedMimeType = fileMediaType(file);
        if (!isAcceptedMediaType(detectedMimeType))
          throw new Error("Unsupported media type");
        await writeFile(id, file);
        return {
          id,
          detectedMimeType,
          byteSize: file.size,
          originalFilename: file.name,
        };
      },
      // A local draft owns references directly in the document.
      async attach() {},
      async remove(id) {
        await writeFile(id);
      },
    },
  };
  return {
    services,
    dispose() {
      for (const url of urls.values())
        void url.then(
          (value) => URL.revokeObjectURL(value),
          () => {},
        );
      urls.clear();
    },
  };
}
