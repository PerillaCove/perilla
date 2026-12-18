import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { TRange } from "platejs";
import type { PlateEditor } from "platejs/react";
import { LABELS } from "@perilla/host/user-facing-labels";
import type { WritingTargetGroup } from "./components/WritingTargetPicker";
import type { ConnectionDialogMode } from "./components/ConnectionDialog";
import { connectionPointerCanHover } from "./connection-pointer";
import {
  addHeadingConnection,
  canInsertConnectionCard,
  currentConnectionPath,
  editConnection,
  insertConnection,
  removeConnection,
  type ConnectionEdit,
} from "./connection-edits";
import { connectionTargetNodeId } from "./connection-graph-model";
import { connectionAtPath } from "./extract-connections";
import {
  editableConnectionAtPath,
  type ConnectionDestination,
  type EditableConnection,
} from "./connection-rules";
import {
  browserViewportSize,
  caretPopoverPlacement,
  connectionHoverPlacement,
  observePopoverViewport,
  type PopoverPlacement,
} from "./popover-placement";
import { useDismissOnOutside } from "./use-dismiss-on-outside";
import { isHeadingType } from "./writing-document";
import type {
  WritingConnection,
  HeadingIndexEntry,
  WritingValue,
} from "./writing-types";
import type { WorkspaceTarget } from "./workspace-headings";

type ConnectionDraft = {
  mode: ConnectionDialogMode;
  destination: ConnectionDestination | null;
  text: string;
  connection: EditableConnection | null;
  headingPath: number[] | null;
};

type HoveredConnection = {
  pointerType: string;
  element: HTMLElement;
  connection: EditableConnection;
};

type ConnectionDialogAnchor =
  HTMLElement | Pick<DOMRect, "left" | "top" | "bottom">;

const connectionDialogAnchorRect = (
  anchor: ConnectionDialogAnchor | null,
): Pick<DOMRect, "left" | "top" | "bottom"> | null =>
  anchor instanceof HTMLElement ? anchor.getBoundingClientRect() : anchor;

export const connectionTargetGroupsFor = ({
  noteId,
  title,
  headings,
  workspace,
}: {
  noteId: string;
  title: string;
  headings: HeadingIndexEntry[];
  workspace: WorkspaceTarget[];
}): WritingTargetGroup[] => [
  {
    noteId,
    noteTitle: title.trim() || LABELS.untitled,
    // A note linking its own root adds no graph information. Its headings
    // remain useful destinations and resolve entirely inside the editor.
    includeNote: false,
    headings,
  },
  ...workspace
    .filter((other) => other.noteId !== noteId)
    .map((other) => ({
      noteId: other.noteId,
      noteTitle: other.title,
      includeNote: true,
      headings: other.headings,
    })),
];

export const connectionDestinationLabel = (
  groups: WritingTargetGroup[],
  destination: ConnectionDestination,
): string => {
  if (destination.kind === "external") return destination.url;
  const group = groups.find(
    (entry) => entry.noteId === destination.targetNoteId,
  );
  const heading = destination.targetBlockId
    ? group?.headings.find(
        (entry) => entry.blockId === destination.targetBlockId,
      )
    : null;
  return heading
    ? `${group?.noteTitle ?? LABELS.untitled} — ${heading.text}`
    : (group?.noteTitle ?? LABELS.untitled);
};

export const connectionDialogGroups = (
  groups: WritingTargetGroup[],
  headingPath: number[] | null,
  value: WritingValue,
  noteId: string,
): WritingTargetGroup[] => {
  const sourceIndex = headingPath?.[0];
  const sourceBlockId =
    typeof sourceIndex === "number" ? value[sourceIndex]?.blockId : undefined;
  if (typeof sourceBlockId !== "string") return groups;
  return groups.map((group) =>
    group.noteId === noteId
      ? {
          ...group,
          headings: group.headings.filter(
            (heading) => heading.blockId !== sourceBlockId,
          ),
        }
      : group,
  );
};

const cloneRange = (range: TRange): TRange => ({
  anchor: { ...range.anchor, path: [...range.anchor.path] },
  focus: { ...range.focus, path: [...range.focus.path] },
});

const caretRect = (): DOMRect | null => {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return range.getClientRects()[0] ?? rect;
  }
  return rect;
};

/** Owns Connect dialog, editing, and prose-hover orchestration. */
export const useConnectionController = ({
  editor,
  editorRootRef,
  value,
  valueRef,
  noteId,
  title,
  headings,
  workspace,
  connections,
  markDirty,
  hideSelectionToolbar,
}: {
  editor: PlateEditor;
  editorRootRef: MutableRefObject<HTMLDivElement | null>;
  value: WritingValue;
  valueRef: MutableRefObject<WritingValue>;
  noteId: string;
  title: string;
  headings: HeadingIndexEntry[];
  workspace: WorkspaceTarget[];
  connections: WritingConnection[];
  markDirty(): void;
  hideSelectionToolbar(): void;
}) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ConnectionDraft>({
    mode: "inline",
    destination: null,
    text: "",
    connection: null,
    headingPath: null,
  });
  const [position, setPosition] = useState<PopoverPlacement>({
    left: 0,
    top: 0,
  });
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dialogAnchorRef = useRef<ConnectionDialogAnchor | null>(null);
  const savedSelectionRef = useRef<TRange | null>(null);

  const targetGroups = useMemo(
    () => connectionTargetGroupsFor({ noteId, title, headings, workspace }),
    [headings, noteId, title, workspace],
  );
  const dialogGroups = useMemo(
    () =>
      connectionDialogGroups(targetGroups, draft.headingPath, value, noteId),
    [draft.headingPath, noteId, targetGroups, value],
  );
  const destinationLabel = useCallback(
    (destination: ConnectionDestination) =>
      connectionDestinationLabel(targetGroups, destination),
    [targetGroups],
  );

  const close = useCallback(() => {
    setOpen(false);
    dialogAnchorRef.current = null;
    savedSelectionRef.current = null;
  }, []);
  useDismissOnOutside(open, close, [panelRef]);

  useEffect(() => {
    if (!open) return;
    const place = () =>
      setPosition(
        caretPopoverPlacement(
          connectionDialogAnchorRect(dialogAnchorRef.current),
          420,
          browserViewportSize(),
        ),
      );
    place();
    return observePopoverViewport(place);
  }, [open]);

  const openDialog = (
    handed?: {
      connection?: EditableConnection;
      anchor: ConnectionDialogAnchor;
    },
    intent: "connect" | "brackets" | "excerpt" = "connect",
  ) => {
    const existing =
      intent === "excerpt"
        ? null
        : (handed?.connection ??
          editableConnectionAtPath(
            editor.children as WritingValue,
            editor.selection?.anchor.path,
          ));
    if (existing) {
      const at = currentConnectionPath(editor, existing) ?? existing.path;
      savedSelectionRef.current = editor.api.range(at) as TRange;
    } else if (editor.selection) {
      savedSelectionRef.current = cloneRange(editor.selection as TRange);
    } else {
      const end = editor.api.end([valueRef.current.length - 1]);
      savedSelectionRef.current = { anchor: end, focus: end } as TRange;
    }
    const selected = existing
      ? existing.text
      : savedSelectionRef.current
        ? editor.api.string(savedSelectionRef.current).trim()
        : "";
    const selectedBlockIndex = existing
      ? null
      : savedSelectionRef.current?.anchor.path[0];
    const headingPath =
      typeof selectedBlockIndex === "number" &&
      isHeadingType(valueRef.current[selectedBlockIndex]?.type)
        ? [selectedBlockIndex]
        : null;
    dialogAnchorRef.current = handed?.anchor ?? caretRect();
    setPosition(
      caretPopoverPlacement(
        connectionDialogAnchorRect(dialogAnchorRef.current),
        420,
        browserViewportSize(),
      ),
    );
    setDraft(
      existing
        ? {
            mode:
              existing.node.type !== "connection_card"
                ? "inline"
                : existing.node.presentation === "excerpt"
                  ? "editExcerpt"
                  : "editCard",
            destination: existing.destination,
            text: existing.text,
            connection: existing,
            headingPath: null,
          }
        : {
            mode:
              intent === "excerpt"
                ? "excerpt"
                : intent === "brackets" && canInsertConnectionCard(editor)
                  ? "empty"
                  : editor.api.isCollapsed()
                    ? "caret"
                    : "inline",
            destination: null,
            text: selected,
            connection: null,
            headingPath,
          },
    );
    // Preserve the insertion selection while handing focus to the dialog.
    editor.tf.blur();
    setOpen(true);
  };

  const removeEditable = (connection: EditableConnection) => {
    if (removeConnection(editor, connection)) markDirty();
    close();
  };

  const apply = (edit: ConnectionEdit) => {
    if (draft.connection) {
      editConnection(editor, draft.connection, edit);
    } else if (draft.headingPath && !("url" in edit) && !edit.presentation) {
      addHeadingConnection(editor, draft.headingPath, {
        referenceId: edit.referenceId,
        targetNoteId: edit.targetNoteId,
        targetBlockId: edit.targetBlockId,
      });
    } else {
      const savedSelection = savedSelectionRef.current;
      insertConnection(editor, savedSelection, edit);
      editor.tf.focus();
    }
    close();
    hideSelectionToolbar();
    markDirty();
  };

  const [hovered, setHovered] = useState<HoveredConnection | null>(null);
  const hoverPanelRef = useRef<HTMLDivElement>(null);
  const hoverTriggerRef = useRef<HTMLElement | null>(null);
  const [hoverPlacement, setHoverPlacement] = useState<PopoverPlacement | null>(
    null,
  );
  const hoverExitRef = useRef<number | null>(null);
  const [emphasizedNodeId, setEmphasizedNodeId] = useState<string | null>(null);

  const keepHover = () => {
    if (hoverExitRef.current === null) return;
    window.clearTimeout(hoverExitRef.current);
    hoverExitRef.current = null;
  };
  const dismissHover = () => {
    keepHover();
    hoverExitRef.current = window.setTimeout(() => {
      hoverTriggerRef.current = null;
      setHovered(null);
      setEmphasizedNodeId(null);
    }, 140);
  };
  const clearHover = () => {
    keepHover();
    hoverTriggerRef.current = null;
    setHovered(null);
    setEmphasizedNodeId(null);
  };
  useDismissOnOutside(Boolean(hovered), clearHover, [
    hoverPanelRef,
    hoverTriggerRef,
  ]);

  useEffect(() => () => keepHover(), []);
  useEffect(() => {
    const surface = editorRootRef.current;
    if (!hovered || !surface) {
      setHoverPlacement(null);
      return;
    }
    const place = () =>
      setHoverPlacement(connectionHoverPlacement(hovered.element, surface));
    place();
    // Host-page scrolling carries the whole editor without changing these coordinates.
    surface.addEventListener("scroll", place, true);
    const resize = new ResizeObserver(place);
    resize.observe(surface);
    return () => {
      surface.removeEventListener("scroll", place, true);
      resize.disconnect();
    };
  }, [editorRootRef, hovered]);

  const onSurfacePointerOver = (event: ReactPointerEvent<HTMLDivElement>) => {
    const inline =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>(
            "a, [data-internal-reference-target]",
          )
        : null;
    if (!inline) return;
    const node = editor.api.toSlateNode(inline);
    const path = node ? editor.api.findPath(node) : undefined;
    if (inline instanceof HTMLAnchorElement) {
      const connection = path
        ? editableConnectionAtPath(editor.children as WritingValue, path)
        : null;
      if (connection) {
        keepHover();
        hoverTriggerRef.current = inline;
        setHovered((current) =>
          current?.element === inline
            ? current
            : { element: inline, connection, pointerType: event.pointerType },
        );
      }
    }
    const connection = path ? connectionAtPath(connections, path) : null;
    setEmphasizedNodeId(connection ? connectionTargetNodeId(connection) : null);
  };

  const onSurfacePointerOut = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!connectionPointerCanHover(event.pointerType)) return;
    if (!(event.target instanceof Element)) return;
    if (event.target.closest("a")) dismissHover();
    const inline = event.target.closest<HTMLElement>(
      "a, [data-internal-reference-target]",
    );
    if (!inline) return;
    if (
      event.relatedTarget instanceof Node &&
      inline.contains(event.relatedTarget)
    ) {
      return;
    }
    setEmphasizedNodeId(null);
  };

  return {
    open,
    draft,
    position,
    panelRef,
    targetGroups: dialogGroups,
    destinationLabel,
    openDialog,
    close,
    apply,
    removeEditable,
    hovered,
    hoverPanelRef,
    hoverPlacement,
    keepHover,
    dismissHover,
    clearHover,
    emphasizedNodeId,
    onSurfacePointerOver,
    onSurfacePointerOut,
  };
};
