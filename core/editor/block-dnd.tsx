import { useLayoutEffect, useRef, type ReactNode } from "react";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import {
  DndPlugin,
  DndScroller,
  onDropNode,
  useDndNode,
  useDropLine,
  type CanDropCallback,
  type UseDndNodeOptions,
} from "@platejs/dnd";
import { useEditorRef, type PlateElementProps } from "platejs/react";
import { OBJECT_BLOCK_TYPES } from "./block-edits";
import { HeadingSectionPlugin } from "./use-collapsed-sections";
import { LABELS } from "@writing-system/host/user-facing-labels";

export const canDropWritingBlock: CanDropCallback = ({
  editor,
  dragItem,
  dragEntry,
  dropEntry,
}) => {
  const isHidden = editor.getOption(HeadingSectionPlugin, "isHidden");
  return (
    "editorId" in dragItem &&
    dragItem.editorId === editor.id &&
    dragEntry[1].length === 1 &&
    dropEntry[1].length === 1 &&
    OBJECT_BLOCK_TYPES.includes(dragEntry[0].type) &&
    dropEntry[0].type !== "cover" &&
    !isHidden?.(dragEntry[1][0]) &&
    !isHidden?.(dropEntry[1][0])
  );
};

/** Plate owns targeting and moves; a drop is a separate history gesture. */
export const dropWritingBlock = (
  editor: Parameters<typeof onDropNode>[0],
  props: Parameters<typeof onDropNode>[1],
) =>
  editor.tf.withNewBatch(() =>
    onDropNode(editor, {
      ...props,
      canDropNode: canDropWritingBlock,
    }),
  );

const BlockDraggable = (props: PlateElementProps) => {
  const editor = useEditorRef();
  const { element, children } = props;
  const nodeRef = useRef<HTMLDivElement>(null);
  const movable = OBJECT_BLOCK_TYPES.includes(element.type);
  const onDropHandler: UseDndNodeOptions["onDropHandler"] = (editor, drop) => {
    if ("element" in drop.dragItem) {
      dropWritingBlock(editor, { ...drop, dragItem: drop.dragItem, element });
    }
    return true;
  };
  const { dragRef, isDragging } = useDndNode({
    element,
    nodeRef,
    preview: { ref: nodeRef },
    canDropNode: canDropWritingBlock,
    drag: { canDrag: movable },
    // This editor has its own upload flow; only internal blocks are targets.
    drop: { accept: "block" },
    onDropHandler,
  });
  const { dropLine } = useDropLine({ id: String(element.id) });
  return (
    <div
      className="writing-block"
      data-dragging={isDragging || undefined}
      data-object-block={editor.api.isVoid(element) || undefined}
      ref={nodeRef}
    >
      {movable ? (
        <div className="writing-block-handle" contentEditable={false}>
          <button
            aria-label={LABELS.moveBlock}
            title={LABELS.moveBlock}
            ref={(node) => {
              dragRef(node);
            }}
            type="button"
            onMouseDown={(event) => event.stopPropagation()}
            onDragEnd={() =>
              editor.setOption(DndPlugin, "dropTarget", undefined)
            }
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            <span aria-hidden="true">⠿</span>
          </button>
        </div>
      ) : null}
      {children}
      {dropLine ? (
        <div
          className="writing-block-drop-line"
          data-edge={dropLine}
          contentEditable={false}
        />
      ) : null}
    </div>
  );
};

const WritingDndProvider = ({ children }: { children: ReactNode }) => (
  <DndProvider backend={HTML5Backend}>{children}</DndProvider>
);

const WritingDndScroller = () => {
  const editor = useEditorRef();
  const containerRef = useRef<HTMLElement | null>(null);
  // The writing scrolls in its section, not in the browser window.
  useLayoutEffect(() => {
    containerRef.current =
      editor.api.toDOMNode(editor)?.closest("section") ?? null;
  }, [editor]);
  return <DndScroller containerRef={containerRef} />;
};

export const WritingDndPlugin = DndPlugin.configure({
  override: {
    plugins: {
      // Persisted blocks can mix present and missing IDs. Plate's default
      // first/last-block shortcut misses gaps; DnD needs every block identified.
      nodeId: { options: { initialValueIds: "always" } },
    },
  },
  handlers: {
    // The handle is editor chrome outside a Slate node. React DnD owns its
    // drag; Slate must not try to serialize it as a text selection.
    onDragStart: ({ event }) => {
      const target = event.target as HTMLElement;
      if (target.closest(".writing-block-handle")) return true;
      if (target.closest('[data-object-block="true"]')) {
        event.preventDefault();
        return true;
      }
    },
  },
  render: {
    aboveSlate: WritingDndProvider,
    afterEditable: WritingDndScroller,
    aboveNodes: ({ editor, element }) => {
      const path = editor.api.findPath(element);
      if (editor.api.isReadOnly() || path?.length !== 1 || !element.id) return;
      return (props) => <BlockDraggable {...props} />;
    },
  },
});
