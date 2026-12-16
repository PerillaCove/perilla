import { useContext, useRef, useState, type ReactNode } from "react";
import { MediaUiContext, MediaEditingContext } from "@writing-system/core/editor/media-ui";
import { Resizable, ResizableProvider, ResizeHandle } from "@platejs/resizable";
import type { TElement } from "platejs";
import { useSelected, useFocused, type PlateElementProps } from "platejs/react";
import { LABELS } from "../../user-facing-labels";
import { useNodeEdits } from "@writing-system/core/editor/use-node-edits";
import { useDismissOnOutside } from "@writing-system/core/editor/use-dismiss-on-outside";
import { NodeTextField } from "@writing-system/core/editor/components/NodeTextField";
import "@writing-system/core/glass-arrow-button.css";

const ImageResizeHandle = ({
  direction,
  selected,
  onReset,
}: {
  direction: "left" | "right";
  selected: boolean;
  onReset(): void;
}) => (
  <ResizeHandle
    aria-hidden="true"
    className={`absolute inset-y-0 z-10 w-5 cursor-ew-resize touch-none select-none before:absolute before:left-1/2 before:top-1/2 before:h-14 before:w-1 before:-translate-x-1/2 before:-translate-y-1/2 before:rounded-full before:transition before:content-[''] ${
      direction === "left" ? "-left-2.5" : "-right-2.5"
    } ${
      selected
        ? "before:bg-nl-accent before:opacity-100"
        : "before:bg-nl-line before:opacity-0 group-hover/media:before:bg-nl-ink-3 group-hover/media:before:opacity-100 [@media(hover:none)]:before:opacity-100"
    }`}
    onDoubleClick={(event) => {
      event.preventDefault();
      event.stopPropagation();
      onReset();
    }}
    options={{ direction, onMouseDown: (event) => event.preventDefault() }}
    title="Drag to resize; double-click for full width"
  />
);

export const MediaFigure = ({
  attributes,
  plateChildren,
  className,
  title,
  headerActions,
  details,
  caption,
  resizable = false,
  onResetSize,
  onRemove,
  children,
}: {
  attributes: PlateElementProps["attributes"];
  /** props.children from Plate — rendered last, outside the chrome. */
  plateChildren: ReactNode;
  className: string;
  title?: string;
  /** Quiet actions belonging to this media object, before its Remove. */
  headerActions?: ReactNode;
  details?: ReactNode;
  caption?: ReactNode;
  resizable?: boolean;
  onResetSize?(): void;
  onRemove(): void;
  children: ReactNode;
}) => {
  const selected = useSelected();
  const focused = useFocused();
  const [editing, setEditing] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const active = editing || (selected && focused);
  useDismissOnOutside(editing, () => setEditing(false), [region]);
  const editButton = (
    <button
      type="button"
      aria-label={LABELS.mediaEdit(title)}
      title={LABELS.mediaEdit(title)}
      className="nl-glass-arrow media-edit-trigger"
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        surface.current?.focus({ preventScroll: true });
        setEditing(true);
      }}
    >
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z" />
      </svg>
    </button>
  );
  const card = (
    <div
      ref={surface}
      role="group"
      aria-label={LABELS.mediaEdit(title)}
      tabIndex={0}
      className="media-edit-surface relative rounded-lg"
      data-selected={(selected && focused) || undefined}
      onFocusCapture={(event) => {
        if (
          !(event.target as HTMLElement).closest(
            "[data-media-playback], .media-edit-trigger",
          )
        )
          setEditing(true);
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setEditing(false);
      }}
      onPointerDown={(event) => {
        if (
          (event.target as HTMLElement).closest(
            "button, input, textarea, a, [role=slider], [data-media-playback]",
          )
        )
          return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        setEditing(true);
      }}
    >
      <MediaEditingContext.Provider value={active}>
        <div className="media-visual-frame">
          {children}
          {!active ? editButton : null}
          {active ? (
            <div
              className="media-editing-toolbar"
              role="group"
              aria-label={LABELS.mediaActions}
            >
              {headerActions}
              <button
                className="nl-glass-button media-overlay-action"
                onClick={onRemove}
                onMouseDown={(event) => event.preventDefault()}
                type="button"
              >
                Remove
              </button>
            </div>
          ) : null}
          {active && details ? (
            <div className="media-overlay-details">{details}</div>
          ) : null}
        </div>
        {caption}
      </MediaEditingContext.Provider>
    </div>
  );
  return (
    <figure {...attributes} className={`${className} font-sans`}>
      <div contentEditable={false} ref={region}>
        {resizable && onResetSize ? (
          <ResizableProvider>
            <Resizable
              className="group/media mx-auto"
              options={{ align: "center", maxWidth: "100%", minWidth: 180 }}
            >
              {card}
              {active ? (
                <ImageResizeHandle
                  direction="left"
                  onReset={onResetSize}
                  selected={active}
                />
              ) : null}
              {active ? (
                <ImageResizeHandle
                  direction="right"
                  onReset={onResetSize}
                  selected={active}
                />
              ) : null}
            </Resizable>
          </ResizableProvider>
        ) : (
          card
        )}
      </div>
      {plateChildren}
    </figure>
  );
};

export const MediaCaption = ({ element }: { element: TElement }) => {
  const { patch } = useNodeEdits(element);
  return (
    <NodeTextField
      inline
      label={LABELS.mediaCaption}
      value={typeof element.caption === "string" ? element.caption : ""}
      onCommit={(caption) => patch({ caption: caption || undefined })}
    />
  );
};

export const MediaFields = ({
  element,
  withAlt = false,
}: {
  element: TElement;
  withAlt?: boolean;
}) => {
  const { patch } = useNodeEdits(element);
  const { canEditAltText } = useContext(MediaUiContext);
  const alt = typeof element.alt === "string" ? element.alt : "";
  return (
    <>
      {withAlt && canEditAltText && (
        <MediaEditingControls>
          <NodeTextField
            label={LABELS.mediaAltText}
            labelHidden
            placeholder={LABELS.mediaAltText}
            onCommit={(next) => patch({ alt: next })}
            value={alt}
          />
        </MediaEditingControls>
      )}
    </>
  );
};

export const MediaEditingControls = ({ children }: { children: ReactNode }) =>
  useContext(MediaEditingContext) ? (
    <div className="media-editing-controls">{children}</div>
  ) : null;
