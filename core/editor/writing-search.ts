import type { WritingRecord } from "@perilla/host/editor/writing-api";
import { extractPlainText, normalizeWritingDocument } from "./writing-document";
import { makeSearchEntry, type WritingSearchEntry } from "@perilla/host/search";
export * from "@perilla/host/search";

export const buildWritingSearchEntries = (
  notes: WritingRecord[],
): WritingSearchEntry[] =>
  notes.map((note) =>
    makeSearchEntry(
      note.id,
      note.title,
      // extractedText is mirrored by the server on every save; extract
      // locally only for records that predate it or were created and never
      // saved.
      note.extractedText ||
        extractPlainText(normalizeWritingDocument(note.document).value),
    ),
  );
