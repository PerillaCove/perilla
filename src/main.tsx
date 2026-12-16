import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  WritingEditor,
  type WritingEditorHandle,
} from "@writing-system/core/editor/WritingEditor";
import { buildWorkspaceNotes } from "@writing-system/core/editor/workspace-headings";
import { extractIncomingConnections } from "@writing-system/core/editor/extract-connections";
import type {
  WritingArrival,
  WritingDestination,
} from "@writing-system/core/writing-position";
import type { WritingRecord } from "./contracts";
import { localServices, readDrafts, addDraft, deleteDraft } from "./library";
import "./style";

import { WritingList } from "@writing-system/core/workspace/WritingList";
import { WritingWorkspaceShell } from "@writing-system/core/workspace/WritingWorkspaceShell";
import { buildWritingSearchEntries } from "@writing-system/core/editor/writing-search";
import { LABELS } from "./features/writing/user-facing-labels";
import { useReaderTheme } from "@writing-system/core/reader/reader-theme";
import {
  readPublications,
  publish,
  type Collection,
  type Settings,
} from "./publisher";
import { computeHeadingAnchors } from "@writing-system/core/article-model";
import { checkDocument } from "./publication";
function Desk({
  initial,
  published,
}: {
  initial: WritingRecord[];
  published: Collection;
}) {
  const [notes, setNotes] = useState(initial);
  const [current, setCurrent] = useState(initial[0]?.id);
  const [navOpen, setNavOpen] = useState(false);
  const { theme, toggleTheme } = useReaderTheme();
  const [collection, setCollection] = useState(published);
  const entries = useMemo(
    () =>
      buildWritingSearchEntries(
        notes.map((note) => ({
          ...note,
          title: note.title.trim() || LABELS.untitled,
        })),
      ),
    [notes],
  );
  const publications = useMemo(
    () =>
      collection.pages.map((page) => ({
        noteId: page.id,
        slug: page.slug,
        title: page.title,
        description: page.description,
        status: "published",
        canonicalUrl: new URL("/writing/" + page.slug + "/", location.origin)
          .href,
        headingAnchors: computeHeadingAnchors(
          checkDocument(page.document),
          page.title,
        ),
      })),
    [collection],
  );
  const [arrival, setArrival] = useState<WritingArrival>();
  const [error, setError] = useState("");
  const editor = useRef<WritingEditorHandle>(null);
  const saved = useRef(notes);
  const switching = useRef(false);
  const workspace = useMemo(() => buildWorkspaceNotes(notes), [notes]);
  const record = notes.find((note) => note.id === current);
  const active = workspace.find((note) => note.noteId === current);
  const host = useMemo(() => localServices(), [current]);
  useEffect(() => () => host.dispose(), [host]);
  useEffect(() => {
    const protect = (e: BeforeUnloadEvent) => {
      if (editor.current?.hasPendingChanges()) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const flush = () => {
      if (document.hidden) void editor.current?.flushPendingSave();
    };
    window.addEventListener("beforeunload", protect);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("beforeunload", protect);
      document.removeEventListener("visibilitychange", flush);
    };
  }, []);
  const update = (next: WritingRecord[]) => {
    saved.current = next;
    setNotes(next);
  };
  const run = async (action: () => void | Promise<void>) => {
    if (switching.current) return;
    switching.current = true;
    setError("");
    try {
      const result = await editor.current?.flushPendingSave();
      if (
        result === "error" ||
        result === "conflict" ||
        editor.current?.hasPendingChanges()
      )
        throw new Error("Resolve unsaved changes before continuing.");
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save changes.");
    } finally {
      switching.current = false;
    }
  };
  function open(
    id: string,
    destination: WritingDestination = { kind: "root" },
  ) {
    void run(() => {
      if (!saved.current.some((note) => note.id === id))
        throw new Error("This writing is missing.");
      setNavOpen(false);
      setCurrent(id);
      setArrival({
        key: crypto.randomUUID(),
        position: { destination, scrollTop: 0 },
      });
    });
  }
  function create() {
    void run(async () => {
      const draft = await addDraft();
      update([draft, ...saved.current]);
      setCurrent(draft.id);
      setArrival(undefined);
      setNavOpen(false);
    });
  }
  async function publishCurrent(settings: Settings | null) {
    const note = saved.current.find((draft) => draft.id === current);
    if (!note) throw new Error("This writing is missing.");
    const next = await publish(collection, note, settings);
    setCollection(next);
  }
  return (
    <WritingWorkspaceShell
      className="h-dvh"
      theme={theme}
      toggleTheme={toggleTheme}
      navOpen={navOpen}
      setNavOpen={setNavOpen}
      sidebar={
        <WritingList
          entries={entries}
          selectedWritingId={current ?? null}
          onSelect={open}
          onCreate={create}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      }
      notice={
        error ? (
          <p
            role="alert"
            className="m-2 shrink-0 break-words rounded-[9px] bg-nl-danger-soft px-3 py-2 text-xs text-nl-danger"
          >
            {error}
          </p>
        ) : null
      }
    >
      <div className="min-h-0 flex-1">
        {record && active ? (
          <WritingEditor
            key={record.id}
            ref={editor}
            services={host.services}
            canEditAltText
            canUploadAudio
            note={record}
            initialValue={active.value}
            workspace={workspace}
            publications={publications}
            onPublish={publishCurrent}
            arrival={arrival}
            resolveIncomingConnections={({ noteId, title, headings }) =>
              extractIncomingConnections(noteId, title, headings, workspace)
            }
            onOpenNote={open}
            onDirtyChange={() => {}}
            onSaved={(note) =>
              update(saved.current.map((d) => (d.id === note.id ? note : d)))
            }
            onDelete={() =>
              void run(async () => {
                const draft = saved.current.find((d) => d.id === record.id)!;
                await deleteDraft(draft);
                const next = saved.current.filter((d) => d.id !== draft.id);
                update(next);
                setCurrent(next[0]?.id);
                setArrival(undefined);
              })
            }
          />
        ) : (
          <div className="flex min-h-full items-center justify-center p-6">
            <div className="rounded-[11px] border border-nl-line-soft bg-nl-panel px-6 py-5 text-nl-ink-2 shadow-nl">
              <p>{LABELS.emptyState}</p>
              <button
                className="mt-3 w-full rounded-[9px] border border-nl-line px-3 py-2 text-[13px] font-medium hover:bg-nl-hover lg:hidden"
                onClick={() => setNavOpen(true)}
              >
                {LABELS.browseList}
              </button>
            </div>
          </div>
        )}
      </div>
    </WritingWorkspaceShell>
  );
}
const root = createRoot(document.getElementById("root")!);
async function start() {
  const published = await readPublications();
  const match = location.pathname.match(/^\/writing\/([a-z0-9-]+)\/?$/);
  if (match) {
    const { preview } = await import("./export");
    root.render(await preview(published.pages, match[1]));
    return;
  }
  root.render(<Desk initial={await readDrafts()} published={published} />);
}
start().catch((error) =>
  root.render(
    <main role="alert">Unable to open the local library. {String(error)}</main>,
  ),
);
