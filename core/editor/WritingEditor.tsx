import { useEditorHost, type HostOptions } from "@perilla/host/editor/editor-host";
import type { SlateEditor } from "platejs";
import {
  ConnectionPreview,
  useConnectionPreview,
  usePreviewAssetUrls,
} from "../connection-preview";
import { editableConnectionAtPath } from "./connection-rules";
import { connectionPath, crossesWritings } from "./connection-model";
import {
  forwardRef,
  useCallback,
  useDeferredValue,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useId,
} from "react";
import { Plate, usePlateEditor, type PlateEditor } from "platejs/react";
import type { Value } from "platejs";
import { insertWritingBlock } from "./block-edits";
import { useInsertionSelection } from "./use-insertion-selection";
import "@perilla/host/editor/writing.css";
import type { WritingConnection, WritingValue } from "./writing-types";
import { buildHeadingIndex } from "./heading-index";
import { useActiveOutline } from "./use-active-outline";
import { OutlinePanel } from "./components/OutlinePanel";
import {
  ConnectionGraph,
  ConnectionGraphOverlay,
  type GraphNode,
} from "./ConnectionGraph";
import { EMPTY_OVERRIDES, useGraphLayout } from "./connection-graph-layout";
import { connectionTargetNodeId } from "./connection-graph-model";
import { cloneEditorValue, ensureHeadingIds } from "./writing-document";
import {
  connectionCountAt,
  connectionAtPath,
  connectionCountsByBlockId,
  extractConnections,
  type IncomingConnectionsResolver,
  type ConnectionRow,
} from "./extract-connections";
import { useEditorReveal } from "./use-editor-reveal";
import { useEditorArrival } from "./use-editor-arrival";
import {
  connectionTargetResolverFor,
  previewImageResolverFor,
  writingLinkResolverFor,
  type WorkspaceTarget,
} from "./workspace-headings";
import {
  ConnectionUiContext,
  WritingEditable,
  noteEditorPlugins,
  type ConnectionUi,
} from "./editor-plugins";
import {
  HeadingSectionContext,
  useCollapsedSections,
} from "./use-collapsed-sections";
import { findNoteMatches } from "./find-in-note";
import { useFindHighlights } from "../use-find-highlights";
import { FindInNoteBar } from "./components/FindInNoteBar";
import {
  FoldResizeHandle,
  PANEL_CONNECTED_DEFAULT_WIDTH,
  PANEL_DEFAULT_WIDTH,
  PanelResizeHandle,
  RestoreConnectionsButton,
  closeFoldSmoothly,
  openFoldSmoothly,
  useConnectionFoldHeight,
  useConnectionPanelWidth,
} from "../connections-panel";
import { SIDEBAR_LABEL_CLASS } from "../sidebar-chrome";
import { useStableHandler } from "./use-stable-handler";
import { scrollToRange } from "../scroll-to-element";
import {
  headingDestination,
  type WritingPosition,
  type WritingArrival,
  type WritingDestination,
} from "../writing-position";
import {
  insertEquationAtSelection,
  insertEquationBlock,
} from "./equation-edits";
import type { WritingRecord } from "@perilla/host/editor/writing-api";
import type { WritingEditorServices } from "@perilla/host/editor/editor-services";
import { useWritingSave } from "./use-writing-save";
import { useWritingMedia } from "./use-writing-media";
import { createMediaSession } from "./media-session";
import { MediaPastePlugin } from "./media-paste-plugin";
import { writingWordCount } from "../writing-word-count";
import { WritingTitle } from "../WritingTitle";
import { titleAudio, TITLE_AUDIO } from "../audio-presentation";
import { AudioAttachmentSlot } from "../AudioAttachment";
import { EditorOpening, EditorOpeningContext } from "./editor-opening";
import { computeHeadingAnchors } from "../article-model";
import { LABELS } from "@perilla/host/user-facing-labels";
import { headingShareUrl } from "@perilla/host/writing-page-url";
import { headingByBlockId } from "../heading-lookup";

import { useDismissOnOutside } from "./use-dismiss-on-outside";
import type { AutosaveOutcome } from "./autosave";
import {
  removeHeadingConnection,
  removeConnectionAt,
} from "./connection-edits";
import {
  ConnectionHoverBar,
  webAddressDisplay,
} from "./components/ConnectionHoverBar";
import { ConnectionDialog } from "./components/ConnectionDialog";
import { ConnectionsPopover } from "./components/ConnectionsPopover";
import { useConnectionsPopover } from "./use-connections-popover";
import { useConnectionController } from "./use-connection-controller";
import {
  IMAGE_FILE_ACCEPT,
  MEDIA_FILE_ACCEPT,
  AUDIO_FILE_ACCEPT,
  isAudioType,
} from "./media-rules";
import { adjacentImageRangeAt, groupAdjacentImages } from "./media-edits";
import { MediaChooser } from "./components/MediaChooser";
import { getEmptyTableNode } from "@platejs/table";
import { markdownBlocks, insertWritingFragment } from "./markdown-paste";
import {
  WritingInsertChooser,
  type WritingInsertKind,
} from "./components/WritingInsertChooser";
import { MediaUiContext, type MediaUi } from "./media-ui";
import { sourceDestination } from "./connection-navigation";

const EMPTY_CONNECTIONS: WritingConnection[] = [];

type WritingEditorProps = HostOptions & {
  note: WritingRecord;
  services: WritingEditorServices;
  canInsertEmbeds?: boolean;
  canEditAltText?: boolean;
  canUploadAudio?: boolean;
  initialValue: WritingValue;
  /** Targets for the whole directory, including unopened writings. */
  workspace: WorkspaceTarget[];
  loadExcerpt?: ConnectionUi["loadExcerpt"];
  resolveIncomingConnections?: IncomingConnectionsResolver;
  /** Travel to a precise place in another note (flushes this one first). */
  onOpenNote(
    noteId: string,
    destination: WritingDestination,
    source?: WritingDestination,
  ): void;
  arrival?: WritingArrival;
  onPrefetchNote?(id: string): void;
  onDelete(): void;
  onDirtyChange(dirty: boolean): void;
  onSaved(note: WritingRecord): void;
};

export type WritingEditorHandle = {
  capturePosition(source?: WritingDestination): WritingPosition;
  focusBody(): void;
  flushPendingSave(): Promise<AutosaveOutcome>;
  hasPendingChanges(): boolean;
};

const ToolbarButton = ({
  children,
  pressed,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pressed?: boolean }) => (
  <button
    {...props}
    className={`inline-flex h-[30px] min-w-[30px] items-center justify-center rounded-[7px] px-[7px] text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent ${
      pressed
        ? "bg-nl-accent-soft text-nl-accent-ink"
        : "bg-transparent text-nl-ink-2 hover:bg-nl-hover hover:text-nl-ink"
    } ${props.className ?? ""}`}
    aria-pressed={pressed}
    type={props.type ?? "button"}
  >
    {children}
  </button>
);

/** The delete confirmation's one body — the wide toolbar's popover and the
 *  narrow toolbar's actions menu both ask with it. */
const DeleteConfirm = ({
  title,
  unsaved,
  published,
  onCancel,
  onConfirm,
  onPublicationSettings,
}: {
  title: string;
  unsaved: boolean;
  published: boolean;
  onCancel(): void;
  onConfirm(): void;
  onPublicationSettings(): void;
}) => (
  <>
    <p className="text-[13px] font-semibold">
      {LABELS.trashConfirm(title.trim() || LABELS.untitled)}
    </p>
    <p className="mt-1 text-xs leading-normal text-nl-ink-3">
      {published ? LABELS.trashPublished : LABELS.trashRetention}
      {!published && unsaved ? ` ${LABELS.trashSaveFirst}` : ""}
    </p>
    <div className="mt-3 flex items-center justify-end gap-2">
      <button
        className="h-[30px] rounded-[7px] px-2.5 text-[12.5px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink"
        onClick={onCancel}
        type="button"
      >
        Cancel
      </button>
      <button
        className="h-[30px] rounded-[7px] bg-nl-danger px-3.5 text-[12.5px] font-semibold text-nl-on-accent transition hover:brightness-105"
        onClick={published ? onPublicationSettings : onConfirm}
        type="button"
      >
        {published ? LABELS.trashOpenPublication : LABELS.trashMove}
      </button>
    </div>
  </>
);

const SaveIndicator = ({
  saveState,
  message,
}: {
  saveState: "clean" | "dirty" | "saving" | "saved" | "error" | "conflict";
  message: string;
}) => {
  const copy =
    message ||
    (
      {
        clean: "Saved",
        dirty: "Unsaved changes",
        saving: "Saving...",
        saved: "Saved just now",
        error: "Save failed",
        conflict: "Conflict",
      } satisfies Record<typeof saveState, string>
    )[saveState];
  const tone =
    saveState === "error" || saveState === "conflict"
      ? "bg-nl-danger"
      : saveState === "dirty" || saveState === "saving"
        ? "bg-nl-accent"
        : "bg-nl-saved";

  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-nl-ink-3">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone}`} />
      <span className="truncate">{copy}</span>
    </span>
  );
};

export const WritingEditor = forwardRef<
  WritingEditorHandle,
  WritingEditorProps
>(function WritingEditor(props: WritingEditorProps, ref) {
  const {
    note,
    services,
    canInsertEmbeds = false,
    canEditAltText = false,
    canUploadAudio = false,
    initialValue,
    workspace,
    loadExcerpt,
    resolveIncomingConnections,
    publications,
    onOpenNote,
    onPrefetchNote,
    arrival,
    onDelete,
    onDirtyChange,
    onSaved,
  } = props;
  const editorRootRef = useRef<HTMLDivElement | null>(null);
  const connectionsId = useId();
  const [title, setTitle] = useState(note.title);
  const [value, setValue] = useState(() => cloneEditorValue(initialValue));
  const [selectionToolbar, setSelectionToolbar] = useState({
    visible: false,
    left: 0,
    top: 0,
  });
  const [graphExpanded, setGraphExpanded] = useState(false);
  // Below lg the connections panel is a collapsed bar so the writing keeps
  // the viewport; expanding it is a per-writing choice.
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [insertionMenu, setInsertionMenu] = useState<
    "media" | "embeds" | "insert" | null
  >(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // The narrow toolbar's one overflow menu; Delete confirms inside it, so
  // moving the writing still asks in place on a phone.
  const [actionsOpen, setActionsOpen] = useState(false);
  const [actionsConfirmDelete, setActionsConfirmDelete] = useState(false);
  const [actionsChooser, setActionsChooser] = useState<
    "media" | "embeds" | "insert" | null
  >(null);
  const editorSurfaceRef = useRef<HTMLDivElement | null>(null);
  const titleMarkerRef = useRef<HTMLButtonElement | null>(null);
  // Popover regions: each holds its trigger and panel, so pressing the
  // trigger toggles while a press anywhere else dismisses.
  /** Read inside updateSelectionToolbar, which is memoized with no deps. */
  const popoverOpenRef = useRef(false);
  const deleteRef = useRef<HTMLDivElement | null>(null);
  const insertionMenuRef = useRef<HTMLDivElement | null>(null);
  const actionsButtonRef = useRef<HTMLSpanElement | null>(null);
  const actionsPanelRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef(title);
  const valueRef = useRef(value);
  const editor: PlateEditor = usePlateEditor<Value>({
    // Plate's heterogeneous Slate/React plugin tuple exceeds its generic
    // inference depth; the editor surface uses the common PlateEditor API.
    plugins: noteEditorPlugins as never,
    // Apply editor invariants before the first render, including the prose
    // continuation after a writing whose persisted last block is a void.
    shouldNormalizeEditor: true,
    value,
  });

  const mediaSession = useMemo(
    () =>
      services.media?.ownership
        ? createMediaSession(note.id, note.document, services)
        : null,
    // The mounted editor owns its original document and Undo history.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [note.id, services],
  );
  const editorServices = mediaSession
    ? {
        ...services,
        save: mediaSession.save,
        media: mediaSession.media,
        resolveAsset: mediaSession.resolveAsset,
      }
    : services;
  const insertionSelection = useInsertionSelection(editor);
  const {
    saveState,
    setSaveState,
    message,
    setMessage,
    markDirty,
    flushPendingSave,
    setAutosaveDeferred,
    hasPendingChanges,
  } = useWritingSave({
    note,
    snapshot: () => ({
      title: titleRef.current,
      value: valueRef.current,
      graphLayout: graphLayout.snapshot(),
    }),
    save: (id, update) => host.save(id, update),
    onSaved: (saved) => {
      if (mediaSession) {
        // Repair identities in place. Plate keeps the original operations for Undo;
        // the session resolves old identities if they reappear in that history.
        editor.tf.withoutSaving(() =>
          editor.tf.withoutNormalizing(() => {
            for (const [node, path] of editor.api.nodes({
              at: [],
              match: (node) => "type" in node,
            })) {
              const [mapped] = mediaSession.remap([node]);
              const props = Object.fromEntries(
                Object.entries(mapped).filter(
                  ([key, item]) =>
                    key !== "children" &&
                    JSON.stringify(item) !==
                      JSON.stringify((node as Record<string, unknown>)[key]),
                ),
              );
              if (Object.keys(props).length)
                editor.tf.setNodes(props as never, { at: path });
            }
          }),
        );
      }
      onSaved(saved);
    },
    onDirtyChange,
  });
  const host = useEditorHost(
    { ...props, services: editorServices },
    () => titleRef.current,
    flushPendingSave,
    markDirty,
  );
  const { publication, publishOpen, openPublishPanel, panelActive } = host;
  const onPickerOpen = useStableHandler(() => {
    setInsertionMenu(null);
    setActionsOpen(false);
    setActionsConfirmDelete(false);
    setActionsChooser(null);
  });
  const {
    uploading,
    hasPendingUpload,
    pickerIntent,
    mediaInputRef,
    retainMediaSelection,
    restoreMediaSelection,
    releaseMediaSelection,
    requestMediaPicker,
    onMediaFileChange,
  } = useWritingMedia({
    editor,
    noteId: note.id,
    services: editorServices.media,
    canUploadAudio,
    insertionSelection,
    onPickerOpen,
    markDirty,
    setSaveState,
    setMessage,
  });
  useEffect(() => {
    if (!mediaSession) return;
    editor.setOption(MediaPastePlugin, "importFragment", async (fragment) => {
      const copied = await mediaSession.importFragment(
        fragment,
        editor.children,
      );
      await mediaSession.preflight([...editor.children, ...copied]);
      return copied;
    });
    editor.setOption(MediaPastePlugin, "onError", (error) => {
      setSaveState("error");
      setMessage(
        error instanceof Error ? error.message : LABELS.imageCopyFailed,
      );
    });
    return () => {
      editor.setOption(MediaPastePlugin, "importFragment", null);
      editor.setOption(MediaPastePlugin, "onError", null);
    };
  }, [editor, mediaSession, setMessage, setSaveState]);

  // How the writer is looking at this writing — which sections are rolled
  // up. View state only: the document never carries it (see
  // use-collapsed-sections.ts), so nothing here reaches a saved note.
  const sections = useCollapsedSections(editor, value, note.id);

  // ⌘F, answered by the writing instead of the browser (find-in-note.ts).
  // View state like collapsing: matches derive from the live value, so
  // edits made with the bar open keep count and marks true.
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [findIndex, setFindIndex] = useState(0);
  const findInputRef = useRef<HTMLInputElement>(null);
  const findMatches = useMemo(
    () => (findOpen ? findNoteMatches(value, findQuery) : []),
    [findOpen, findQuery, value],
  );
  // An edit can shrink the list under the standing index; clamp, never wrap.
  const activeFindIndex = Math.min(
    findIndex,
    Math.max(findMatches.length - 1, 0),
  );
  const activeFindMatch = findMatches[activeFindIndex] ?? null;

  const stepFind = useCallback(
    (delta: 1 | -1) => {
      if (findMatches.length === 0) return;
      setFindIndex(
        (activeFindIndex + delta + findMatches.length) % findMatches.length,
      );
    },
    [activeFindIndex, findMatches.length],
  );

  const openFind = useCallback(() => {
    setFindOpen(true);
    // The timeout lets the bar mount first; focus once it exists.
    window.setTimeout(() => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    }, 0);
  }, []);

  const closeFind = useCallback(() => {
    setFindOpen(false);
    setFindIndex(0);
    editor.tf.focus();
  }, [editor]);

  // The outline — a floating map of the writing's headings (outline.ts,
  // components/OutlinePanel.tsx). View state like find and the folds, and
  // transient like find: summoned, consulted, and dismissed by a press
  // anywhere else — never chrome the writing pays for.
  const [outlineOpen, setOutlineOpen] = useState(false);
  const outlineRef = useRef<HTMLDivElement | null>(null);
  const outlineButtonRef = useRef<HTMLSpanElement | null>(null);
  const scrollSectionRef = useRef<HTMLElement | null>(null);

  const toggleOutline = useCallback(() => setOutlineOpen((open) => !open), []);
  const closeOutline = useCallback(() => setOutlineOpen(false), []);

  // Plate's node-to-DOM mapping is ready after commit. Match indices stay
  // aligned even if an endpoint is temporarily unavailable during an edit.
  const [findDOMRanges, setFindDOMRanges] = useState<(Range | null)[]>([]);
  useEffect(() => {
    setFindDOMRanges(
      findMatches.map((match) => {
        try {
          return editor.api.toDOMRange(match.range) ?? null;
        } catch {
          return null;
        }
      }),
    );
  }, [editor, findMatches]);
  useFindHighlights(findDOMRanges, findDOMRanges[activeFindIndex] ?? null);

  // Travel answers find actions, never ordinary edits to the writing.
  const activeFindMatchRef = useRef(activeFindMatch);
  activeFindMatchRef.current = activeFindMatch;

  // Travel: the active match opens whatever section hides it — the same
  // move a reference's travel makes — and glides into view.
  const revealFindBlock = sections.revealIndex;
  useEffect(() => {
    const match = activeFindMatchRef.current;
    if (!findOpen || !match) return;
    revealFindBlock(match.blockIndex);
    // The timeout lets the reveal reach the DOM before measuring.
    let cancelPendingScroll: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      try {
        const domRange = editor.api.toDOMRange(match.range);
        if (domRange) cancelPendingScroll = scrollToRange(domRange);
      } catch {
        // Not rendered right now; stepping again scrolls.
      }
    }, 0);
    return () => {
      window.clearTimeout(timer);
      cancelPendingScroll?.();
    };
  }, [activeFindIndex, editor, findOpen, findQuery, revealFindBlock]);

  // Everything derived for the panel, graph, counts, and word count reads
  // this deferred value: a keystroke's own render then reuses the cached
  // derivations (their inputs have not changed yet) and the memoized
  // surfaces skip entirely; the derivations catch up in the lower-priority
  // render that follows. Editing correctness never sits behind it — the
  // collapsed sections above read the live value.
  const deferredValue = useDeferredValue(value);

  const headings = useMemo(
    () => buildHeadingIndex(note.id, deferredValue),
    [note.id, deferredValue],
  );
  // A writing with no headings has no outline — not an empty panel, no
  // panel: the button and the map exist only when there is structure to map.
  const hasHeadings = headings.length > 0;
  const resolveTarget = useMemo(
    () => connectionTargetResolverFor(note.id, workspace),
    [note.id, workspace],
  );
  const resolveWritingLink = useMemo(
    () => writingLinkResolverFor(note.id, workspace, publications),
    [note.id, publications, workspace],
  );
  const connections = useMemo(
    () =>
      extractConnections(
        note.id,
        title,
        deferredValue,
        headings,
        resolveTarget,
        resolveWritingLink,
      ),
    [
      deferredValue,
      headings,
      note.id,
      resolveTarget,
      resolveWritingLink,
      title,
    ],
  );
  // This note's published page — the address incoming links arrive by, and
  // the anchors (as drafted) a link's fragment can name in it.
  const selfPage = useMemo(() => {
    const knownPublication =
      publication ?? publications.find((entry) => entry.noteId === note.id);
    return knownPublication?.status === "published"
      ? {
          slug: knownPublication.slug,
          canonicalUrl: knownPublication.canonicalUrl,
          anchors: computeHeadingAnchors(deferredValue, title),
        }
      : null;
  }, [deferredValue, note.id, publication, publications, title]);
  const publicHeadingLink = useMemo(() => {
    const saved =
      publication ?? publications.find((entry) => entry.noteId === note.id);
    return (blockId: string) => {
      const heading =
        saved?.status === "published"
          ? headingByBlockId(saved.headingAnchors, blockId)
          : undefined;
      return heading
        ? headingShareUrl(saved!.canonicalUrl, heading.anchor)
        : null;
    };
  }, [note.id, publication, publications]);
  const incomingConnections = useMemo(
    () =>
      resolveIncomingConnections?.({
        noteId: note.id,
        title,
        headings,
        selfPage,
      }) ?? EMPTY_CONNECTIONS,
    [headings, note.id, selfPage, title, resolveIncomingConnections],
  );
  // The whole neighborhood — this note's own references and the ones made
  // into it — feeds the markers. The graph draws only the note's own
  // references, the same authored direction a published page shows.
  const allConnections = useMemo(
    () => [...connections, ...incomingConnections],
    [connections, incomingConnections],
  );
  const fold = useConnectionFoldHeight(host.foldKey);
  const graphLayout = useGraphLayout(
    note.id,
    note.graphLayout,
    () => markDirty(),
    EMPTY_OVERRIDES,
  );
  const panelWidth = useConnectionPanelWidth(
    host.widthKey,
    panelActive || connections.length > 0
      ? PANEL_CONNECTED_DEFAULT_WIDTH
      : PANEL_DEFAULT_WIDTH,
  );
  const connectionCounts = useMemo(
    () => connectionCountsByBlockId(allConnections),
    [allConnections],
  );
  const titleConnectionCount = useMemo(
    () => connectionCountAt(null, allConnections),
    [allConnections],
  );
  useDismissOnOutside(deleteOpen, () => setDeleteOpen(false), [deleteRef]);
  const closeActions = useCallback(() => {
    setActionsOpen(false);
    setActionsConfirmDelete(false);
    setActionsChooser(null);
    releaseMediaSelection();
  }, [releaseMediaSelection]);
  useDismissOnOutside(actionsOpen, closeActions, [
    actionsButtonRef,
    actionsPanelRef,
  ]);
  const dismissInsertionMenu = useCallback(() => {
    setInsertionMenu(null);
    releaseMediaSelection();
  }, [releaseMediaSelection]);
  useDismissOnOutside(Boolean(insertionMenu), dismissInsertionMenu, [
    insertionMenuRef,
  ]);
  useDismissOnOutside(
    outlineOpen,
    closeOutline,
    [outlineRef, outlineButtonRef],
    false,
  );

  const syncDOMSelection = useStableHandler(() => {
    // Slate throttles native selection changes. Input and UI handoffs must
    // use the actual caret before a render can restore the older model range.
    // Composition owns its selection until the IME commits.
    if (editor.api.isComposing()) return;
    const selection = window.getSelection();
    if (!editor.api.isFocused() || !selection?.rangeCount) return;
    const range = editor.api.toSlateRange(selection, {
      exactMatch: false,
      suppressThrow: true,
    });
    if (range) editor.tf.select(range);
  });

  const updateSelectionToolbar = useCallback(() => {
    // A popover opened from the toolbar has taken the focus, so the editor's
    // selection reads as collapsed. Hiding the toolbar on that would pull
    // the ground out from under the popover the writer is using.
    if (popoverOpenRef.current) return;
    syncDOMSelection();
    // Touch devices get the native selection UI; the floating toolbar is
    // driven by keyboard/mouse events and would only fight it.
    if (window.matchMedia("(pointer: coarse)").matches) {
      setSelectionToolbar((current) =>
        current.visible ? { ...current, visible: false } : current,
      );
      return;
    }
    const selection = window.getSelection();
    const surface = editorSurfaceRef.current;
    if (
      !selection ||
      selection.rangeCount === 0 ||
      selection.isCollapsed ||
      !surface
    ) {
      setSelectionToolbar((current) =>
        current.visible ? { ...current, visible: false } : current,
      );
      return;
    }

    const anchorNode = selection.anchorNode;
    const focusNode = selection.focusNode;
    if (
      !anchorNode ||
      !focusNode ||
      !surface.contains(anchorNode) ||
      !surface.contains(focusNode)
    ) {
      setSelectionToolbar((current) =>
        current.visible ? { ...current, visible: false } : current,
      );
      return;
    }

    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setSelectionToolbar((current) =>
        current.visible ? { ...current, visible: false } : current,
      );
      return;
    }

    const top = rect.top > 72 ? rect.top - 50 : rect.bottom + 12;
    // The toolbar is centered on `left`; a symmetric margin no wider than
    // half the viewport keeps it fully on-screen in narrow windows.
    const margin = Math.min(180, Math.max(16, window.innerWidth / 2 - 12));
    const left = Math.min(
      Math.max(rect.left + rect.width / 2, margin),
      window.innerWidth - margin,
    );
    setSelectionToolbar({ visible: true, left, top });
  }, [syncDOMSelection]);

  useEffect(() => {
    // Onto the marker button, never the heading: the retired heading-level
    // recipe is still baked into already-published pages' CSS, and must
    // find nothing to match (writing.css).
    const elements = editorRootRef.current?.querySelectorAll<HTMLElement>(
      "[data-heading-block-id]",
    );
    elements?.forEach((element) => {
      const marker = element.querySelector<HTMLElement>(
        ".writing-connection-marker",
      );
      if (!marker) return;
      const blockId = element.dataset.headingBlockId;
      const count = blockId ? (connectionCounts.get(blockId) ?? 0) : 0;
      if (count > 0) marker.dataset.connectionCount = String(count);
      else delete marker.dataset.connectionCount;
    });
    const titleMarker = titleMarkerRef.current;
    if (titleConnectionCount > 0) {
      titleMarker?.setAttribute(
        "data-connection-count",
        String(titleConnectionCount),
      );
    } else titleMarker?.removeAttribute("data-connection-count");
  }, [connectionCounts, titleConnectionCount]);

  useEffect(() => {
    // mouseup and keyup on the window, not on the writing surface. That is
    // the whole difference: a drag that reaches the start or end of a line
    // is usually released just past the text, in the reading column's
    // padding, and the surface's own mouseup never fires for those.
    const update = () => window.setTimeout(updateSelectionToolbar, 0);
    window.addEventListener("mouseup", update);
    window.addEventListener("keyup", update);
    window.addEventListener("resize", updateSelectionToolbar);
    window.addEventListener("scroll", updateSelectionToolbar, true);
    return () => {
      window.removeEventListener("mouseup", update);
      window.removeEventListener("keyup", update);
      window.removeEventListener("resize", updateSelectionToolbar);
      window.removeEventListener("scroll", updateSelectionToolbar, true);
    };
  }, [updateSelectionToolbar]);

  const hideSelectionToolbar = useCallback(
    () => setSelectionToolbar((current) => ({ ...current, visible: false })),
    [],
  );
  const connectionController = useConnectionController({
    editor,
    editorRootRef,
    value,
    valueRef,
    noteId: note.id,
    title,
    headings,
    workspace,
    connections,
    markDirty,
    hideSelectionToolbar,
  });
  popoverOpenRef.current = connectionController.open;
  const hoveredConnection = connectionController.hovered
    ? connectionAtPath(
        connections,
        connectionController.hovered.connection.path,
      )
    : null;

  const { revealGraphNode, followConnection, revealDestination, cancelReveal } =
    useEditorReveal({
      editor,
      editorRootRef,
      valueRef,
      sections,
      connections,
      onOpenNote,
    });
  useEditorArrival(arrival, scrollSectionRef, revealDestination, cancelReveal);

  const previewImageFor = useMemo(
    () => previewImageResolverFor(workspace),
    [workspace],
  );
  const previewAssets = usePreviewAssetUrls(services.resolveAsset);
  const previewRevision = useMemo(
    () => ({
      value,
      workspace,
      dialogOpen: connectionController.open,
    }),
    [value, workspace, connectionController.open],
  );
  const prosePreview = useConnectionPreview(
    editorSurfaceRef,
    (element) => {
      if (connectionController.open) return null;
      const node = editor.api.toSlateNode(element);
      const path = node ? editor.api.findPath(node) : undefined;
      const connection = path ? connectionAtPath(connections, path) : null;
      const editable = path
        ? editableConnectionAtPath(editor.children as WritingValue, path)
        : null;
      if (!connection || connection.target.state !== "resolved" || !editable)
        return null;
      const target = connection.target;
      const sameIsland = !crossesWritings(connection);
      const imageId = previewImageFor(target.writing.id, target.place.blockId);
      return {
        sameIsland,
        title: target.place.blockId
          ? target.text
          : (target.title ?? target.text),
        graphNodeId: connectionTargetNodeId(connection),
        imageKey: imageId,
        onPrepare: sameIsland
          ? undefined
          : () => onPrefetchNote?.(target.writing.id),
        loadImage: imageId ? () => previewAssets.load(imageId) : undefined,
        imageFailed: imageId
          ? () => previewAssets.invalidate(imageId)
          : undefined,
        onNavigate: () => {
          connectionController.clearHover();
          followConnection(connection);
        },
        onEdit: () => {
          connectionController.clearHover();
          connectionController.openDialog({
            connection: editable,
            anchor: element,
          });
        },
        onRemove: () => {
          connectionController.clearHover();
          connectionController.removeEditable(editable);
        },
      };
    },
    previewRevision,
  );

  // ── A title/heading marker's own list ── (shared machinery; the hook)
  const connectionsPopover = useConnectionsPopover(
    allConnections,
    syncDOMSelection,
  );
  const openConnections = useStableHandler(
    (blockId: string | null, anchor: HTMLElement) => {
      // A marker opens navigation UI, so Slate must stop restoring its old
      // caret while that UI is consulted or dismissed.
      editor.tf.deselectDOM();
      editor.tf.blur();
      connectionsPopover.open(blockId, anchor);
    },
  );

  /**
   * A row is the intentional leaving the pill click no longer performs:
   * to another note, or — for the other end of an in-note connection — a
   * travel-and-flash within this one.
   */
  const selectConnectionRow = (row: ConnectionRow) => {
    connectionsPopover.close();
    const { connection, direction } = row;
    const source = headingDestination(connectionsPopover.blockId);
    if (direction === "outgoing") {
      followConnection(connection, source);
      return;
    }
    const destination = sourceDestination(connection);
    onOpenNote(connection.source.writing.id, destination, source);
  };

  const followCard: NonNullable<ConnectionUi["followCard"]> = useStableHandler(
    (element) => {
      const path = editor.api.findPath(element);
      if (!path) return;
      const connection = connectionAtPath(connections, path);
      if (connection?.target.state === "resolved") followConnection(connection);
    },
  );
  const editCard: NonNullable<ConnectionUi["editCard"]> = useStableHandler(
    (element, anchor) => {
      const path = editor.api.findPath(element);
      if (!path) return;
      const editable = editableConnectionAtPath(
        editor.children as WritingValue,
        path,
      );
      if (editable)
        connectionController.openDialog({ connection: editable, anchor });
    },
  );

  const connectionUi = useMemo<ConnectionUi>(() => {
    const localIds = new Set(headings.map((heading) => heading.blockId));
    return {
      selfNoteId: note.id,
      loadExcerpt,
      followCard,
      editCard,
      cardDetails: (target) => {
        const local = target.targetNoteId === note.id;
        const targetTitle = local
          ? headings.find((h) => h.blockId === target.targetBlockId)?.text
          : resolveTarget(
              target.targetNoteId,
              target.targetBlockId,
              target.referenceId,
            )?.text;
        return {
          title: targetTitle ?? "",
          assetId: previewImageFor(target.targetNoteId, target.targetBlockId),
        };
      },
      hasLocalHeading: (blockId) => localIds.has(blockId),
      resolveTarget,
      resolveWritingLink,
      openConnections,
      headingLink: publicHeadingLink,
    };
  }, [
    followCard,
    editCard,
    loadExcerpt,
    previewImageFor,
    openConnections,
    headings,
    note.id,
    resolveTarget,
    resolveWritingLink,
    publicHeadingLink,
  ]);

  const syncValue = (nextValue: WritingValue) => {
    const normalized = ensureHeadingIds(nextValue);
    valueRef.current = normalized.value;
    setValue(normalized.value);
    if (normalized.changed) {
      // Write the freshly minted ids onto the nodes that lacked them, and
      // nothing else. Replacing the whole value here (setValue) discarded
      // the undo history, so Mod+Z did nothing after making a heading — and
      // headings are exactly the blocks this repair fires for. `withoutSaving`
      // keeps the id from becoming an undo step of its own.
      queueMicrotask(() => {
        editor.tf.withoutSaving(() => {
          normalized.value.forEach((node, index) => {
            const previous = nextValue[index] as { blockId?: string };
            if (node.blockId === previous?.blockId) return;
            editor.tf.setNodes({ blockId: node.blockId } as never, {
              at: [index],
            });
          });
        });
      });
    }
    markDirty();
  };

  const hasPendingMedia = () =>
    hasPendingUpload() ||
    editor.getOption(MediaPastePlugin, "pendingImports") > 0;

  useImperativeHandle(ref, () => ({
    capturePosition: (source) => ({
      destination: source ?? null,
      scrollTop: scrollSectionRef.current?.scrollTop ?? 0,
    }),
    focusBody: () => {
      editor.tf.select(editor.api.start([]));
      editor.tf.focus();
    },
    async flushPendingSave() {
      if (hasPendingMedia()) {
        setMessage("Finish adding media before leaving this writing.");
        return "error";
      }
      return flushPendingSave();
    },
    hasPendingChanges: () => hasPendingChanges() || hasPendingMedia(),
  }));

  const wordCount = useMemo(
    () => writingWordCount(deferredValue),
    [deferredValue],
  );

  const editedLabel = useMemo(() => {
    const updatedAt = new Date(note.updatedAt);
    if (Number.isNaN(updatedAt.getTime())) {
      return `${wordCount} ${wordCount === 1 ? "word" : "words"}`;
    }
    const time = updatedAt.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
    return `Edited today at ${time} · ${wordCount} ${
      wordCount === 1 ? "word" : "words"
    }`;
  }, [note.updatedAt, wordCount]);

  const updateTitle = useStableHandler((next: string) => {
    titleRef.current = next;
    setTitle(next);
    markDirty();
  });
  const hasTitleAudio = titleAudio(value);
  const opening = useMemo(
    () => ({
      title: (
        <WritingTitle
          title={title}
          audioTrigger={
            hasTitleAudio ? <AudioAttachmentSlot id={TITLE_AUDIO} /> : undefined
          }
          onChange={updateTitle}
          onOpenConnections={(anchor) => openConnections(null, anchor)}
          markerRef={titleMarkerRef}
        />
      ),
      status: editedLabel,
    }),
    [title, updateTitle, openConnections, editedLabel, hasTitleAudio],
  );

  // Highlight state for the floating toolbar. Recomputed on the renders
  // triggered by selection-toolbar updates, so it tracks the live selection.
  const anchorTopIndex = editor.selection?.anchor.path[0];
  const activeBlockType =
    typeof anchorTopIndex === "number"
      ? String(value[anchorTopIndex]?.type ?? "p")
      : "p";
  let activeMarks: Record<string, unknown> = {};
  try {
    activeMarks = (editor.api.marks() as Record<string, unknown> | null) ?? {};
  } catch {
    activeMarks = {};
  }

  const setBlockType = (type: "p" | `h${1 | 2 | 3 | 4 | 5 | 6}`) => {
    editor.tf.setNodes(
      type === "p"
        ? ({ type, blockId: undefined } as never)
        : ({ type } as never),
    );
    markDirty();
  };

  /**
   * Unwraps rather than deletes: the connection goes, its words stay. See
   * connection-edits.ts — removing a heading's connection must never remove
   * the heading's name.
   */
  const removeConnection = (connection: WritingConnection) => {
    try {
      if (
        connectionPath(connection).length === 0 &&
        connection.referenceId &&
        connection.source.place.blockId
      ) {
        const sourceIndex = valueRef.current.findIndex(
          (node) => node.blockId === connection.source.place.blockId,
        );
        if (sourceIndex === -1) throw new Error("Missing source heading");
        removeHeadingConnection(editor, [sourceIndex], connection.referenceId);
      } else {
        removeConnectionAt(editor, connectionPath(connection) as never);
      }
      markDirty();
    } catch {
      setSaveState("error");
      setMessage("Could not remove that connection. Reload and try again.");
    }
  };

  // Stable identities keep the outline and graph from redrawing when an
  // editor keystroke changes unrelated surface state.
  const handleOutlineSelect = useStableHandler((blockId: string) => {
    onOpenNote(note.id, headingDestination(blockId));
  });
  const handleSelectGraphNode = useStableHandler(revealGraphNode);
  // The fold's own pill handler steps the fold aside after the travel —
  // the outline's rule above — while the expanded overlay stays put.
  const handleSelectFoldGraphNode = useStableHandler((node: GraphNode) => {
    revealGraphNode(node);
    closeFoldSmoothly(fold.foldRef.current, () => setConnectionsOpen(false));
  });
  const toggleConnectionsFold = useStableHandler(() => {
    if (connectionsOpen) {
      closeFoldSmoothly(fold.foldRef.current, () => setConnectionsOpen(false));
      return;
    }
    setConnectionsOpen(true);
    openFoldSmoothly(fold.foldRef.current);
  });
  const handleExpandGraph = useCallback(() => setGraphExpanded(true), []);

  const hasCover = editor.children.some(
    (node) => (node as { type?: string }).type === "cover",
  );
  const adjacentImages = adjacentImageRangeAt(
    value,
    typeof anchorTopIndex === "number" ? anchorTopIndex : -1,
  );
  const combineAdjacentImages = () => {
    if (typeof anchorTopIndex !== "number") return;
    if (groupAdjacentImages(editor, anchorTopIndex)) markDirty();
    releaseMediaSelection();
    setInsertionMenu(null);
    closeActions();
  };
  const mediaUi = useMemo<MediaUi>(
    () => ({
      canInsertEmbeds,
      canEditAltText,
      resolveAudio: mediaSession?.resolveAudio ?? services.resolveAsset,
      replaceAudio:
        canUploadAudio && services.media
          ? (element) =>
              requestMediaPicker({
                kind: "audio",
                element,
              })
          : undefined,
      resolveAsset: editorServices.resolveAsset,
      addImagesToGallery: services.media
        ? (element) => requestMediaPicker({ kind: "append-carousel", element })
        : undefined,
    }),
    [
      requestMediaPicker,
      canInsertEmbeds,
      canEditAltText,
      canUploadAudio,
      mediaSession,
      services.resolveAsset,
      services.media,
      editorServices.resolveAsset,
    ],
  );

  const focusAfterEmbed = useRef(false);
  useEffect(() => {
    if (!focusAfterEmbed.current) return;
    focusAfterEmbed.current = false;
    editor.tf.focus();
  }, [editor, insertionMenu, actionsChooser]);

  const insertEmbed = (insert: (editor: SlateEditor) => void) => {
    if (!canInsertEmbeds) return;
    restoreMediaSelection();
    insert(editor);
    focusAfterEmbed.current = true;
    dismissInsertionMenu();
    closeActions();
    markDirty();
  };

  const insertStructure = (kind: WritingInsertKind, source = "") => {
    restoreMediaSelection();
    if (!editor.selection) editor.tf.select(editor.api.end([]));
    if (kind === "excerpt") {
      dismissInsertionMenu();
      closeActions();
      connectionController.openDialog(undefined, "excerpt");
      return;
    }
    if (kind === "math") insertEquationBlock(editor);
    if (kind === "table") {
      insertWritingBlock(
        editor,
        getEmptyTableNode(editor, { rowCount: 3, colCount: 2, header: true }),
        { continueWriting: false },
      );
      if (editor.selection)
        editor.tf.select(editor.api.start([editor.selection.focus.path[0]]));
    }
    if (kind === "diagram")
      insertWritingBlock(
        editor,
        { type: "diagram", source: "", children: [{ text: "" }] },
        { continueWriting: false },
      );
    if (kind === "markdown")
      insertWritingFragment(editor, markdownBlocks(source));
    focusAfterEmbed.current = kind === "table" || kind === "markdown";
    dismissInsertionMenu();
    closeActions();
    markDirty();
  };
  const insertionChooser = (
    kind: "media" | "embeds" | "insert",
    onClose: () => void,
  ) =>
    kind === "insert" ? (
      <WritingInsertChooser onChoose={insertStructure} onClose={onClose} />
    ) : kind === "embeds" ? (
      host.chooseEmbed(insertEmbed, onClose)
    ) : (
      <MediaChooser
        canCombine={Boolean(adjacentImages)}
        hasCover={hasCover}
        onCarousel={() => requestMediaPicker({ kind: "carousel" })}
        onClose={onClose}
        onCombine={combineAdjacentImages}
        onCover={() => requestMediaPicker({ kind: "cover" })}
        onInline={() => requestMediaPicker({ kind: "inline" })}
        onAudio={
          canUploadAudio
            ? () => requestMediaPicker({ kind: "audio" })
            : undefined
        }
      />
    );

  const insertDivider = () => {
    insertionSelection.restore();
    insertWritingBlock(editor, { type: "divider", children: [{ text: "" }] });
    editor.tf.focus();
    markDirty();
  };

  /**
   * The floating toolbar's ∑ follows the selection's structure: words from
   * one prose block become inline TeX, while a selection across real lines
   * becomes one display equation through the header's block insertion path.
   */
  const insertEquationFromSelectionToolbar = () => {
    const changed = insertEquationAtSelection(editor);
    setSelectionToolbar((current) => ({ ...current, visible: false }));
    if (changed) markDirty();
  };

  // ⌘F finds within this writing; ⌘G steps matches and ⌘⇧O opens Structure.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (event.key === "f") {
        event.preventDefault();
        openFind();
      }
      if (event.key === "g" && findOpen) {
        event.preventDefault();
        stepFind(event.shiftKey ? -1 : 1);
      }
      // With Shift held the key reports uppercase. No headings, no
      // outline — the keystroke answers only where the button would.
      if (event.key.toLowerCase() === "o" && event.shiftKey && hasHeadings) {
        event.preventDefault();
        toggleOutline();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [findOpen, hasHeadings, openFind, stepFind, toggleOutline]);

  // Escape closes the outline — unless another popover or the find bar is
  // open, whose own dismissal is what Escape means then. Capture phase: the find
  // bar's own Escape closes it and React flushes that state before the
  // same event reaches a bubble listener here — re-registered by that
  // flush, the guard below would read find as already closed and take the
  // outline with it.
  useEffect(() => {
    if (!outlineOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (connectionController.open || publishOpen || deleteOpen || findOpen)
        return;
      // The panel's search field holding text answers this Escape itself,
      // by clearing — running ahead of it here must not also close.
      if (
        event.target instanceof HTMLInputElement &&
        event.target.value !== "" &&
        outlineRef.current?.contains(event.target)
      )
        return;
      closeOutline();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    closeOutline,
    deleteOpen,
    findOpen,
    connectionController.open,
    outlineOpen,
    publishOpen,
  ]);

  const activeOutlineId = useActiveOutline(
    outlineOpen,
    headings,
    scrollSectionRef,
    sections.ui.collapsedIds,
  );

  const attachRoot = useStableHandler((element: HTMLDivElement | null) => {
    editorRootRef.current = element;
    panelWidth.containerRef.current = element;
  });

  // The explicit minmax(0,1fr) column matters: with an implicit auto
  // column, the toolbar's intrinsic width would size the track past the
  // viewport and clip the writing on narrow screens. The connections column
  // is the writer's to size — dragged at its edge, remembered per browser.
  const writing = (
    <div
      className="relative grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] bg-nl-bg lg:grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_var(--nl-connections-w)]"
      ref={attachRoot}
      style={
        {
          "--nl-connections-w": panelWidth.collapsed
            ? "0px"
            : `${panelWidth.width}px`,
        } as never
      }
    >
      <header
        onPointerDownCapture={insertionSelection.capture}
        onFocusCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            insertionSelection.capture();
        }}
        onMouseDown={(event) => {
          if ((event.target as HTMLElement).closest("button"))
            event.preventDefault();
        }}
        className="nl-chrome relative flex min-w-0 items-center gap-2 border-b border-nl-line bg-nl-bg py-2.5 pl-3 pr-[56px] sm:pl-6 lg:col-span-2 lg:pr-[68px]"
      >
        {/* The right padding keeps the last control clear of the app menu
              button, which is fixed to the top-right corner above every
              route (src/components/AppMenu). */}
        {/* Insert tools scroll on narrow screens; Save and friends stay
              pinned on the right. */}
        {/* The span carries the dismiss-region ref: ToolbarButton spreads
            props but does not forward refs, and one wrapper beats churning
            a shared primitive for a single caller. No headings, no button —
            the outline exists only where there is structure to map. */}
        {hasHeadings ? (
          <span className="shrink-0" ref={outlineButtonRef}>
            <ToolbarButton
              aria-expanded={outlineOpen}
              aria-label={LABELS.outline}
              className="disabled:opacity-50"
              pressed={outlineOpen}
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleOutline}
              title={LABELS.outline}
            >
              <span aria-hidden="true" className="fa-solid fa-bars-staggered" />
            </ToolbarButton>
          </span>
        ) : null}

        {/* One doorway for media, with type and placement chosen in sequence. */}
        <div
          className="relative hidden shrink-0 items-center gap-1 sm:flex"
          ref={insertionMenuRef}
        >
          {(["media", "embeds", "insert"] as const)
            .filter((kind) =>
              kind === "media"
                ? services.media
                : kind === "insert" || canInsertEmbeds,
            )
            .map((kind) => (
              <button
                key={kind}
                aria-expanded={insertionMenu === kind}
                aria-label={
                  kind === "insert"
                    ? LABELS.insert
                    : kind === "media"
                      ? LABELS.mediaChooser
                      : LABELS.embedChooser
                }
                className={`h-[30px] rounded-[7px] px-2.5 text-[12.5px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent disabled:opacity-60 ${
                  insertionMenu === kind
                    ? "bg-nl-accent-soft text-nl-accent-ink"
                    : "text-nl-ink-2 hover:bg-nl-hover hover:text-nl-ink"
                }`}
                disabled={kind === "media" && uploading}
                onClick={() => {
                  if (insertionMenu === kind) {
                    dismissInsertionMenu();
                    return;
                  }
                  retainMediaSelection();
                  setInsertionMenu(kind);
                }}
                onMouseDown={(event) => event.preventDefault()}
                type="button"
              >
                {kind === "insert"
                  ? LABELS.insert
                  : kind === "embeds"
                    ? LABELS.embeds
                    : uploading
                      ? "Uploading"
                      : LABELS.media}
              </button>
            ))}
          {insertionMenu ? (
            <div
              aria-label={
                insertionMenu === "insert"
                  ? LABELS.insert
                  : insertionMenu === "media"
                    ? LABELS.mediaChooser
                    : LABELS.embedChooser
              }
              className="absolute left-0 top-full z-40 mt-2 w-[310px] max-w-[calc(100vw-24px)] rounded-[10px] border border-nl-line nl-frost font-writing-ui text-nl-ink shadow-nl-float motion-safe:animate-note-enter"
              role="dialog"
            >
              {insertionChooser(insertionMenu, dismissInsertionMenu)}
            </div>
          ) : null}
        </div>

        {/* Below sm the insert strip and the secondary actions fold into
            this one menu — the outline keeps its seat, and
            the strip's horizontal scroll goes with the strip. */}
        <span className="sm:hidden" ref={actionsButtonRef}>
          <ToolbarButton
            aria-expanded={actionsOpen}
            aria-label={LABELS.moreActions}
            pressed={actionsOpen}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setActionsConfirmDelete(false);
              setActionsChooser(null);
              setActionsOpen((open) => !open);
            }}
            title={LABELS.moreActions}
          >
            <span aria-hidden="true" className="fa-solid fa-ellipsis" />
          </ToolbarButton>
        </span>
        {actionsOpen ? (
          <div
            className={`absolute left-3 top-full z-40 mt-2 max-w-[calc(100vw-24px)] rounded-[10px] border border-nl-line nl-frost p-1.5 font-writing-ui text-nl-ink shadow-nl-float motion-safe:animate-note-enter sm:hidden ${
              actionsConfirmDelete || actionsChooser ? "w-[310px]" : "w-[220px]"
            }`}
            ref={actionsPanelRef}
          >
            {actionsConfirmDelete ? (
              <div className="p-1.5">
                <DeleteConfirm
                  onPublicationSettings={() => {
                    closeActions();
                    openPublishPanel();
                  }}
                  onCancel={closeActions}
                  onConfirm={() => {
                    closeActions();
                    onDelete();
                  }}
                  published={
                    (
                      publication ??
                      publications.find((entry) => entry.noteId === note.id)
                    )?.status === "published"
                  }
                  title={title}
                  unsaved={saveState !== "clean" && saveState !== "saved"}
                />
              </div>
            ) : actionsChooser ? (
              insertionChooser(actionsChooser, closeActions)
            ) : (
              <>
                {services.media ? (
                  <button
                    className="flex h-[34px] w-full items-center rounded-[7px] px-2.5 text-left text-[13px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink disabled:opacity-50"
                    disabled={uploading}
                    onClick={() => {
                      retainMediaSelection();
                      setActionsChooser("media");
                    }}
                    type="button"
                  >
                    {uploading ? "Uploading" : LABELS.media}
                  </button>
                ) : null}
                <button
                  className="flex h-[34px] w-full items-center rounded-[7px] px-2.5 text-left text-[13px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink disabled:opacity-50"
                  onClick={() => {
                    closeActions();
                    insertDivider();
                  }}
                  type="button"
                >
                  Divider
                </button>
                <button
                  className="flex h-[34px] w-full items-center rounded-[7px] px-2.5 text-left text-[13px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink disabled:opacity-50"
                  onClick={() => {
                    retainMediaSelection();
                    setActionsChooser("insert");
                  }}
                  type="button"
                >
                  {LABELS.insert}
                </button>
                {canInsertEmbeds ? (
                  <button
                    className="flex h-[34px] w-full items-center rounded-[7px] px-2.5 text-left text-[13px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink disabled:opacity-50"
                    type="button"
                    aria-label={LABELS.embedChooser}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      retainMediaSelection();
                      setActionsChooser("embeds");
                    }}
                  >
                    {LABELS.embeds}
                  </button>
                ) : null}
                <div className="mx-1 my-1.5 border-t border-nl-line-soft" />
                <button
                  className="flex h-[34px] w-full items-center rounded-[7px] px-2.5 text-left text-[13px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-danger"
                  onClick={() => setActionsConfirmDelete(true)}
                  type="button"
                >
                  Delete
                </button>
              </>
            )}
          </div>
        ) : null}

        {services.media ? (
          <input
            ref={mediaInputRef}
            className="hidden"
            type="file"
            accept={
              pickerIntent?.kind === "audio"
                ? AUDIO_FILE_ACCEPT
                : pickerIntent?.kind === "inline"
                  ? canUploadAudio
                    ? MEDIA_FILE_ACCEPT
                    : MEDIA_FILE_ACCEPT.split(",")
                        .filter((type) => !isAudioType(type))
                        .join(",")
                  : IMAGE_FILE_ACCEPT
            }
            multiple={
              pickerIntent?.kind === "carousel" ||
              pickerIntent?.kind === "append-carousel"
            }
            onChange={onMediaFileChange}
          />
        ) : null}

        <div className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] sm:flex [&::-webkit-scrollbar]:hidden">
          <button
            className="h-[30px] shrink-0 rounded-[7px] px-2.5 text-[12.5px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink disabled:opacity-60"
            aria-label="Insert divider"
            onClick={insertDivider}
            type="button"
          >
            Divider
          </button>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1">
          {/* Far right below sm, per the narrow bar's order: what remains
              beside the menu is the save state and (with the grant) the
              one primary action. */}
          <div className="order-last min-w-0 max-w-[110px] sm:order-none sm:mr-1.5 sm:max-w-none">
            <SaveIndicator saveState={saveState} message={message} />
          </div>
          {/* No Save button: saving is the autosave scheduler's job, and
              the indicator to the left is the honest report of it. ⌘S still
              flushes for anyone who reaches for it. */}
          {host.toolbar}
          <div className="relative hidden sm:block" ref={deleteRef}>
            <button
              className="h-[30px] rounded-[7px] px-2.5 text-[12.5px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-danger"
              aria-expanded={deleteOpen}
              onClick={() => setDeleteOpen((open) => !open)}
              type="button"
            >
              Delete
            </button>
            {deleteOpen ? (
              <div className="absolute right-0 top-full z-20 mt-2 w-[280px] max-w-[calc(100vw-24px)] rounded-[10px] border border-nl-line nl-frost p-3 font-writing-ui text-nl-ink shadow-nl-float">
                <DeleteConfirm
                  onPublicationSettings={() => {
                    setDeleteOpen(false);
                    openPublishPanel();
                  }}
                  onCancel={() => setDeleteOpen(false)}
                  onConfirm={() => {
                    setDeleteOpen(false);
                    onDelete();
                  }}
                  published={
                    (
                      publication ??
                      publications.find((entry) => entry.noteId === note.id)
                    )?.status === "published"
                  }
                  title={title}
                  unsaved={saveState !== "clean" && saveState !== "saved"}
                />
              </div>
            ) : null}
          </div>
        </div>

        {/* Floats under the header's edge: it
            neither shifts the toolbar nor scrolls away with the text. */}
        {findOpen ? (
          <div className="absolute right-3 top-full z-40 mt-2">
            <FindInNoteBar
              activeIndex={activeFindIndex}
              inputRef={findInputRef}
              onClose={closeFind}
              onQueryChange={(next) => {
                setFindQuery(next);
                setFindIndex(0);
              }}
              onStep={stepFind}
              query={findQuery}
              total={findMatches.length}
            />
          </div>
        ) : null}

        {/* Structure exists only when there are headings to navigate. */}
        {outlineOpen && hasHeadings ? (
          <div className="absolute left-3 top-full z-40 mt-2" ref={outlineRef}>
            <OutlinePanel
              activeBlockId={activeOutlineId}
              headings={headings}
              onClose={closeOutline}
              onSelect={handleOutlineSelect}
            />
          </div>
        ) : null}
      </header>

      {panelWidth.collapsed ? (
        <RestoreConnectionsButton
          alternate={panelActive}
          panelId={connectionsId}
          onClick={panelWidth.toggleCollapsed}
        />
      ) : null}

      <section
        data-writing-scroll=""
        className="writing-scroll min-h-0 min-w-0 overflow-auto"
        ref={scrollSectionRef}
      >
        {/* The soft rise fires on every keyed remount, i.e. whenever a
              different writing opens. */}
        <div className="writing-column min-h-full motion-safe:animate-note-enter">
          <EditorOpeningContext.Provider value={opening}>
            {!hasTitleAudio ? <EditorOpening /> : null}
            <ConnectionUiContext.Provider value={connectionUi}>
              <MediaUiContext.Provider value={mediaUi}>
                <HeadingSectionContext.Provider value={sections.ui}>
                  <Plate
                    editor={editor}
                    onValueChange={({ value: nextValue }) =>
                      syncValue(nextValue as WritingValue)
                    }
                  >
                    <div
                      onPointerOut={connectionController.onSurfacePointerOut}
                      onPointerOver={connectionController.onSurfacePointerOver}
                      ref={prosePreview.attach}
                    >
                      <WritingEditable
                        className="writing min-h-[52dvh] outline-none"
                        style={{ caretColor: "var(--nl-accent)" }}
                        onDOMBeforeInput={syncDOMSelection}
                        onKeyDown={(event) => {
                          if (
                            (event.metaKey || event.ctrlKey) &&
                            event.key === "s"
                          ) {
                            event.preventDefault();
                            void flushPendingSave();
                          }
                          if (
                            (event.metaKey || event.ctrlKey) &&
                            event.key === "k"
                          ) {
                            event.preventDefault();
                            syncDOMSelection();
                            connectionController.openDialog();
                          }
                          if (
                            event.key === "[" &&
                            !event.metaKey &&
                            !event.ctrlKey &&
                            !event.altKey &&
                            editor.selection
                          ) {
                            const point = editor.api.before(editor.selection, {
                              distance: 1,
                              unit: "character",
                            });
                            const previous =
                              point &&
                              editor.api.string({
                                anchor: point,
                                focus: editor.selection.anchor,
                              });
                            if (previous === "[") {
                              event.preventDefault();
                              editor.tf.delete({
                                distance: 1,
                                reverse: true,
                                unit: "character",
                              });
                              connectionController.openDialog(
                                undefined,
                                "brackets",
                              );
                            }
                          }
                        }}
                        placeholder={LABELS.bodyPlaceholder}
                      />
                    </div>
                  </Plate>
                </HeadingSectionContext.Provider>
              </MediaUiContext.Provider>
            </ConnectionUiContext.Provider>
          </EditorOpeningContext.Provider>
        </div>
      </section>

      {selectionToolbar.visible ? (
        <div
          className="fixed z-50 flex max-w-[min(92vw,48rem)] -translate-x-1/2 items-center gap-0.5 overflow-visible rounded-[10px] border border-nl-line nl-frost p-1 font-writing-ui shadow-nl-float"
          style={{
            left: selectionToolbar.left,
            top: selectionToolbar.top,
          }}
          onMouseDown={(event) => {
            if (event.target instanceof HTMLInputElement) return;
            event.preventDefault();
          }}
        >
          <ToolbarButton
            aria-label="Paragraph"
            pressed={activeBlockType === "p"}
            onClick={() => setBlockType("p")}
          >
            P
          </ToolbarButton>
          {/* h2 upward, never h1: the title is the page's only h1, so the
                body's top level is h2. Offering an H1 button here would put
                two h1s on the published page — the SEO problem the title
                heading exists to remove. */}
          {[2, 3, 4, 5, 6].map((level) => (
            <ToolbarButton
              aria-label={`Heading ${level}`}
              key={level}
              pressed={activeBlockType === `h${level}`}
              onClick={() => setBlockType(`h${level}` as never)}
            >
              H{level}
            </ToolbarButton>
          ))}
          <div className="mx-1 h-4 w-px bg-nl-line" />
          <button
            aria-expanded={connectionController.open}
            aria-label={LABELS.connect}
            className="nl-connect-button inline-flex h-[30px] items-center justify-center gap-1.5 rounded-[7px] px-2.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection"
            onClick={() =>
              connectionController.open
                ? connectionController.close()
                : connectionController.openDialog()
            }
            type="button"
          >
            <span aria-hidden="true">⟂</span>
            {LABELS.connect}
          </button>
          <div className="mx-1 h-4 w-px bg-nl-line" />
          <ToolbarButton
            aria-label="Bold"
            className="font-bold"
            pressed={Boolean(activeMarks.bold)}
            onClick={() => {
              editor.tf.toggleMark("bold");
              markDirty();
            }}
          >
            B
          </ToolbarButton>
          <ToolbarButton
            aria-label="Italic"
            className="italic"
            pressed={Boolean(activeMarks.italic)}
            onClick={() => {
              editor.tf.toggleMark("italic");
              markDirty();
            }}
          >
            I
          </ToolbarButton>
          {/* One prose line becomes inline TeX; a selection crossing a real
                line boundary becomes one display equation. */}
          <ToolbarButton
            aria-label="Turn the selection into math"
            onClick={insertEquationFromSelectionToolbar}
          >
            ∑
          </ToolbarButton>
        </div>
      ) : null}

      {/* Connected words carry the same edit/remove handle whether their
            destination is in this world or on the web. */}
      <ConnectionPreview controller={prosePreview} />
      {connectionController.hovered &&
      (!hoveredConnection ||
        hoveredConnection.target.state !== "resolved" ||
        connectionController.hovered.pointerType === "touch") &&
      connectionController.hoverPlacement &&
      !connectionController.open ? (
        <ConnectionHoverBar
          destination={
            connectionController.hovered.connection.destination.kind ===
            "external"
              ? webAddressDisplay(
                  connectionController.hovered.connection.destination.url,
                )
              : connectionController.destinationLabel(
                  connectionController.hovered.connection.destination,
                )
          }
          href={
            connectionController.hovered.connection.destination.kind ===
              "external" && !hoveredConnection
              ? connectionController.hovered.connection.destination.url
              : undefined
          }
          onNavigate={() => {
            if (!hoveredConnection) return;
            connectionController.clearHover();
            followConnection(hoveredConnection);
          }}
          onEdit={() => {
            const hovered = connectionController.hovered;
            if (!hovered) return;
            connectionController.openDialog({
              connection: hovered.connection,
              anchor: hovered.element,
            });
            connectionController.clearHover();
          }}
          onPointerEnter={connectionController.keepHover}
          onPointerLeave={connectionController.dismissHover}
          onRemove={() => {
            const connection = connectionController.hovered?.connection;
            if (!connection) return;
            connectionController.removeEditable(connection);
            connectionController.clearHover();
          }}
          panelRef={connectionController.hoverPanelRef}
          placement={connectionController.hoverPlacement}
        />
      ) : null}

      {/* The title/heading marker's list, anchored under the "⟂ n" it came from.
            Rendered here, outside the editable, so position: fixed means the
            viewport — chunk wrappers never become its containing block. */}
      {connectionsPopover.placement && connectionsPopover.rows.length > 0 ? (
        <ConnectionsPopover
          onRemove={(row) => {
            removeConnection(row.connection);
            connectionsPopover.close();
          }}
          onSelect={selectConnectionRow}
          placement={connectionsPopover.placement}
          ref={connectionsPopover.panelRef}
          rows={connectionsPopover.rows}
        />
      ) : null}

      {/* One surface for destinations in this world and outside it, anchored
            at the selection for toolbars, Mod+K, and [[ alike. */}
      {connectionController.open ? (
        <div
          className="fixed z-50"
          ref={connectionController.panelRef}
          style={connectionController.position}
        >
          <ConnectionDialog
            mode={connectionController.draft.mode}
            groups={connectionController.targetGroups}
            initialDestination={connectionController.draft.destination}
            initialText={connectionController.draft.text}
            maxHeight={connectionController.position.maxHeight}
            onCancel={connectionController.close}
            onRemove={
              connectionController.draft.connection
                ? () =>
                    connectionController.removeEditable(
                      connectionController.draft.connection!,
                    )
                : undefined
            }
            onSubmit={connectionController.apply}
          />
        </div>
      ) : null}

      {host.overlay}
      {graphExpanded ? (
        <ConnectionGraphOverlay
          connections={connections}
          onClose={() => setGraphExpanded(false)}
          onOverridesChange={graphLayout.apply}
          onDragActiveChange={setAutosaveDeferred}
          onReset={graphLayout.reset}
          resetVersion={graphLayout.resetVersion}
          onSelectNode={handleSelectGraphNode}
          overrides={graphLayout.overrides}
        />
      ) : null}

      <aside
        id={connectionsId}
        className={`relative flex min-h-0 min-w-0 flex-col border-t border-nl-line-soft bg-nl-bg lg:border-l lg:border-t-0 ${panelWidth.collapsed ? "lg:hidden" : ""}`}
      >
        <PanelResizeHandle
          onPointerDown={panelWidth.onHandlePointerDown}
          onReset={panelWidth.resetWidth}
        />
        {/* Below lg the panel folds away by default so the writing keeps
              the viewport, and its top edge drags the way the panel's inner
              edge does beside the writing. */}
        {connectionsOpen ? (
          <FoldResizeHandle
            onPointerDown={fold.onHandlePointerDown}
            onReset={fold.resetHeight}
          />
        ) : null}
        <button
          className={`flex w-full items-center justify-between px-4 py-2.5 ${SIDEBAR_LABEL_CLASS} transition hover:text-nl-ink lg:hidden`}
          onClick={toggleConnectionsFold}
          aria-expanded={connectionsOpen}
          type="button"
        >
          <span>{host.panelLabel}</span>
          <span>{connectionsOpen ? "▾" : "▸"}</span>
        </button>
        <div
          className={`${
            connectionsOpen ? "flex" : "hidden"
          } h-[var(--nl-fold-h,auto)] max-h-[var(--nl-fold-h,40dvh)] min-h-0 flex-col lg:flex lg:h-auto lg:max-h-none lg:flex-1`}
          ref={fold.foldRef}
          style={
            fold.height || panelActive
              ? ({
                  "--nl-fold-h": fold.height ? `${fold.height}px` : "40dvh",
                } as never)
              : undefined
          }
        >
          {host.panel(
            <ConnectionGraph
              connections={connections}
              emphasizedNodeId={
                connectionController.emphasizedNodeId ??
                prosePreview.active?.details.graphNodeId
              }
              onExpand={handleExpandGraph}
              onCollapse={panelWidth.toggleCollapsed}
              onOverridesChange={graphLayout.apply}
              onDragActiveChange={setAutosaveDeferred}
              onReset={graphLayout.reset}
              resetVersion={graphLayout.resetVersion}
              onSelectNode={handleSelectFoldGraphNode}
              overrides={graphLayout.overrides}
            />,
            panelWidth.width,
            panelWidth.collapsed,
            connectionsOpen,
            panelWidth.toggleCollapsed,
          )}
        </div>
      </aside>
    </div>
  );
  return host.wrap(
    writing,
    () => {
      if (panelWidth.collapsed) panelWidth.toggleCollapsed();
    },
    () => {
      if (!connectionsOpen) toggleConnectionsFold();
    },
  );
});
