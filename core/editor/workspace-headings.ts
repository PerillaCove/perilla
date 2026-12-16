import { previewImageAssetId } from "../preview-image";
/**
 * Directory targets resolve connections before their documents load. Loaded
 * documents add the values used to derive incoming connections from local edits.
 */

import type {
  ConnectionTargetResolver,
  HeadingIndexEntry,
  LinkedWriting,
  WritingValue,
  WritingLinkResolver,
} from "./writing-types";
import { normalizeWritingDocument } from "./writing-document";
import { buildHeadingIndex } from "./heading-index";
import { headingByBlockId } from "../heading-lookup";
import {
  computeHeadingPreviewAnchors,
  type HeadingAnchor,
} from "../article-model";
import { LABELS } from "@writing-system/host/user-facing-labels";
import type { WritingRecord } from "@writing-system/host/editor/writing-api";

export type WorkspaceHeading = Pick<HeadingIndexEntry, "blockId" | "text"> &
  Partial<Pick<HeadingIndexEntry, "level" | "path" | "noteId">>;

export type WorkspaceTarget = {
  previewImageAssetId?: string | null;
  noteId: string;
  title: string;
  headings: WorkspaceHeading[];
  /** The anchors its headings would publish under, as drafted. */
  anchors: HeadingAnchor[];
};

export type WorkspaceNote = WorkspaceTarget & {
  value: WritingValue;
  headings: HeadingIndexEntry[];
};

// Records are replaced (not mutated) on save, so an unchanged record keeps
// its derived entry — the workspace rebuild after each keystroke-save cycle
// only re-normalizes the note that actually changed.
const derived = new WeakMap<WritingRecord, WorkspaceNote>();

export const buildWorkspaceNotes = (
  records: WritingRecord[],
): WorkspaceNote[] =>
  records.map((record) => {
    const cached = derived.get(record);
    if (cached) return cached;
    const value = normalizeWritingDocument(record.document).value;
    const note: WorkspaceNote = {
      noteId: record.id,
      title: record.title.trim() || LABELS.untitled,
      value,
      previewImageAssetId: previewImageAssetId(value),
      headings: buildHeadingIndex(record.id, value),
      anchors: computeHeadingPreviewAnchors(value, record.title),
    };
    derived.set(record, note);
    return note;
  });

export const previewImageResolverFor = (notes: readonly WorkspaceTarget[]) => {
  const byNoteId = new Map(notes.map((note) => [note.noteId, note]));
  return (noteId: string, blockId: string | null): string | null => {
    const note = byNoteId.get(noteId);
    if (!note) return null;
    const heading = blockId ? headingByBlockId(note.anchors, blockId) : null;
    return heading?.previewImageAssetId ?? note.previewImageAssetId ?? null;
  };
};

/**
 * Resolves foreign headings against the workspace — every directory entry except
 * the current one, whose live editor value outranks its last-saved record.
 */
export const connectionTargetResolverFor = (
  selfNoteId: string,
  notes: WorkspaceTarget[],
): ConnectionTargetResolver => {
  const byNoteId = new Map(
    notes
      .filter((note) => note.noteId !== selfNoteId)
      .map((note) => [
        note.noteId,
        {
          title: note.title,
          byId: new Map(
            note.headings.map((heading) => [heading.blockId, heading]),
          ),
        },
      ]),
  );
  return (targetNoteId, targetBlockId) => {
    const note = byNoteId.get(targetNoteId);
    if (!note) return null;
    if (targetBlockId === null) {
      return {
        noteId: targetNoteId,
        noteTitle: note.title,
        blockId: null,
        text: note.title,
      };
    }
    const heading = note.byId.get(targetBlockId);
    if (!heading) return null;
    return {
      noteId: targetNoteId,
      noteTitle: note.title,
      blockId: targetBlockId,
      text: heading.text,
    };
  };
};

/**
 * Resolves hyperlinks against the caller's own publications: the slug names
 * a note published there, the workspace supplies its current title and, for
 * a fragment, the heading whose draft anchor it names — the same drafts
 * every other connection resolves against here. Only published slugs
 * resolve — a link to an unpublished page is dead on the public site, so
 * the editor does not call it a connection either. The current note never
 * resolves: a writing linking its own page says nothing.
 */
export const writingLinkResolverFor = (
  selfNoteId: string,
  notes: WorkspaceTarget[],
  publications: { noteId: string; slug: string; status: string }[],
): WritingLinkResolver => {
  const byNoteId = new Map(notes.map((note) => [note.noteId, note]));
  const bySlug = new Map<
    string,
    {
      note: WorkspaceTarget;
      byId: Map<string, WorkspaceHeading>;
      blockIdByAnchor: Map<string, string>;
    }
  >();
  for (const publication of publications) {
    if (publication.status !== "published") continue;
    if (publication.noteId === selfNoteId) continue;
    const note = byNoteId.get(publication.noteId);
    if (!note) continue;
    bySlug.set(publication.slug, {
      note,
      byId: new Map(note.headings.map((heading) => [heading.blockId, heading])),
      blockIdByAnchor: new Map(
        note.anchors.map((entry) => [entry.anchor, entry.blockId]),
      ),
    });
  }
  return (slug, anchor): LinkedWriting | null => {
    const published = bySlug.get(slug);
    if (!published) return null;
    const blockId = anchor ? published.blockIdByAnchor.get(anchor) : null;
    const heading = blockId ? (published.byId.get(blockId) ?? null) : null;
    return {
      noteId: published.note.noteId,
      noteTitle: published.note.title,
      heading: heading
        ? { blockId: heading.blockId, text: heading.text }
        : null,
    };
  };
};
