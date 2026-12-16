import { useState, useRef, type ReactElement, type ReactNode } from "react";
import type { SlateEditor } from "platejs";
import { slugFromTitle } from "@writing-system/core/article-model";
import { useDismissOnOutside } from "@writing-system/core/editor/use-dismiss-on-outside";
import type { WritingEditorServices } from "./editor-services";
import type { Settings } from "../../../publisher";
import type { PublicationRecord, WritingRecord } from "./writing-api";
import type { AutosaveOutcome } from "@writing-system/core/editor/autosave";
import { LABELS } from "../user-facing-labels";

export type HostOptions = {
  publications: (PublicationRecord & Settings)[];
  onPublish(settings: Settings | null): Promise<void>;
  chooseEmbed?: (
    onChoose: (insert: (editor: SlateEditor) => void) => void,
    onClose: () => void,
  ) => ReactNode;
};
export function useEditorHost(
  options: HostOptions & {
    note: WritingRecord;
    services: WritingEditorServices;
  },
  getTitle: () => string,
  flush: () => Promise<AutosaveOutcome>,
  _markDirty: () => void,
) {
  const publication = options.publications.find(
    (page) => page.noteId === options.note.id,
  );
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishBusy, setBusy] = useState(false);
  const [publishError, setError] = useState("");
  const [publishNotice, setNotice] = useState("");
  const [pubTitle, setPubTitle] = useState("");
  const [pubSlug, setPubSlug] = useState("");
  const [pubDescription, setPubDescription] = useState("");
  const publishRef = useRef<HTMLDivElement>(null);
  useDismissOnOutside(publishOpen, () => {
    if (!publishBusy) setPublishOpen(false);
  }, [publishRef]);
  function openPublishPanel() {
    const title = publication?.title || getTitle().trim() || LABELS.untitled;
    setPubTitle(title);
    setPubSlug(publication?.slug ?? slugFromTitle(title));
    setPubDescription(publication?.description ?? "");
    setNotice("");
    setError("");
    setPublishOpen(true);
  }
  async function submit(settings: Settings | null) {
    if (publishBusy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const saved = await flush();
      if (saved === "error" || saved === "conflict")
        throw new Error("Save the draft before publishing.");
      await options.onPublish(settings);
      setNotice(
        settings ? "Site downloaded." : "Removed from the downloaded site.",
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not prepare the publication.",
      );
    } finally {
      setBusy(false);
    }
  }
  const runPublish = () =>
    submit({ title: pubTitle, slug: pubSlug, description: pubDescription });
  const runUnpublish = () => submit(null);
  const toolbar = (
    <div className="static sm:relative" ref={publishRef}>
      <button
        className={`h-[30px] rounded-[7px] px-3.5 text-[12.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent disabled:opacity-60 ${
          publication?.status === "published"
            ? "bg-nl-accent-soft text-nl-accent-ink hover:brightness-[0.98]"
            : "nl-primary-cta active:translate-y-px"
        }`}
        aria-expanded={publishOpen}
        aria-label={LABELS.publishAria}
        onClick={() => {
          if (publishOpen) {
            setPublishOpen(false);
            return;
          }
          openPublishPanel();
        }}
        type="button"
      >
        {publication?.status === "published" ? "Published" : "Publish"}
      </button>
      {publishOpen ? (
        <div className="absolute left-3 right-3 top-full z-20 mt-2 max-h-[calc(100dvh-110px)] max-w-[calc(100vw-24px)] overflow-y-auto rounded-[8px] border border-nl-line nl-frost p-3 font-writing-ui text-nl-ink shadow-nl-float sm:left-auto sm:right-0 sm:w-[400px]">
          <label className="mb-2 grid gap-1 text-xs text-nl-ink-3">
            <span>URL slug</span>
            <div className="flex items-center gap-1">
              <span className="shrink-0 text-[12.5px] text-nl-ink-3">
                /writing/
              </span>
              <input
                className="w-full rounded-[7px] border border-nl-line bg-nl-bg px-2 py-1.5 text-[13px] text-nl-ink outline-none focus:border-nl-accent focus:ring-2 focus:ring-nl-accent"
                onChange={(event) => setPubSlug(event.target.value)}
                value={pubSlug}
              />
            </div>
          </label>
          <label className="mb-2 grid gap-1 text-xs text-nl-ink-3">
            <span>Title</span>
            <input
              className="rounded-[7px] border border-nl-line bg-nl-bg px-2 py-1.5 text-[13px] text-nl-ink outline-none focus:border-nl-accent focus:ring-2 focus:ring-nl-accent"
              onChange={(event) => setPubTitle(event.target.value)}
              value={pubTitle}
            />
          </label>
          <label className="mb-2.5 grid gap-1 text-xs text-nl-ink-3">
            <span>Description</span>
            <textarea
              className="min-h-[64px] resize-y rounded-[7px] border border-nl-line bg-nl-bg px-2 py-1.5 text-[13px] leading-snug text-nl-ink outline-none focus:border-nl-accent focus:ring-2 focus:ring-nl-accent"
              maxLength={500}
              onChange={(event) => setPubDescription(event.target.value)}
              placeholder="Shown to search engines and link previews."
              value={pubDescription}
            />
          </label>
          <p className="mb-3 text-xs leading-relaxed text-nl-ink-2">
            Publishing downloads a ZIP of all published islands. Replace the
            files on your own host to make changes live.
          </p>
          {publishError ? (
            <p className="mb-2 text-xs text-nl-danger">{publishError}</p>
          ) : null}
          {publishNotice ? (
            <p className="mb-2 flex items-center gap-1.5 text-xs text-nl-ink-2">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-nl-saved" />
              {publishNotice}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            <button
              className="nl-primary-cta h-[30px] rounded-[7px] px-3.5 text-[12.5px] font-semibold transition active:translate-y-px disabled:opacity-60"
              disabled={publishBusy}
              onClick={() => void runPublish()}
              type="button"
            >
              {publishBusy
                ? "Working..."
                : publication?.status === "published"
                  ? "Republish"
                  : "Publish"}
            </button>
            {publication?.status === "published" ? (
              <>
                <a
                  className="text-[12.5px] font-medium text-nl-accent-ink hover:text-nl-accent"
                  href={publication.canonicalUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  View ↗
                </a>
                <button
                  className="ml-auto h-[30px] rounded-[7px] px-2.5 text-[12.5px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-danger"
                  disabled={publishBusy}
                  onClick={() => void runUnpublish()}
                  type="button"
                >
                  Unpublish
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
  return {
    foldKey: "writing-system-editor-connections-height",
    widthKey: "writing-system-connections-width",
    toolbar,
    publication,
    publishOpen,
    openPublishPanel,
    panelActive: false,
    panelLabel: LABELS.connections,
    save: options.services.save,
    chooseEmbed: options.chooseEmbed ?? (() => null),
    overlay: null,
    panel: (
      graph: ReactNode,
      _width: number,
      _collapsed: boolean,
      _open: boolean,
      _collapse: () => void,
    ) => graph,
    wrap: (writing: ReactElement, _column: () => void, _fold: () => void) =>
      writing,
  };
}
