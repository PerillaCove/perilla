import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { MouseEvent } from "react";
import { createPortal } from "react-dom";
import type {
  ConnectionTargetResolver,
  WritingValue,
  WritingLinkResolver,
} from "./writing-types";
import { hasSectionContent } from "./heading-sections";
import {
  HeadingSectionContext,
  HeadingSectionPlugin,
} from "./use-collapsed-sections";
import { insertBreakElement } from "./break-edits";
import { LABELS } from "@perilla/host/user-facing-labels";
import { IslandCardContent } from "../IslandCardContent";
import { SectionExcerpt } from "../WritingArticle";
import type { LoadExcerpt } from "../section-excerpt";
import { MediaUiContext } from "./media-ui";
import { useAssetUrl } from "./use-asset-url";
import { useMediaArrival } from "../use-media-arrival";
import type { AuthoredConnectionReference } from "./writing-types";

import { EmbedElement } from "@perilla/host/editor/EmbedEditor";
import { writingPageFromUrl } from "@perilla/host/writing-page-url";
import {
  BoldPlugin,
  CodePlugin,
  StrikethroughPlugin,
  H1Plugin,
  H2Plugin,
  H3Plugin,
  H4Plugin,
  H5Plugin,
  H6Plugin,
  ItalicPlugin,
  SubscriptPlugin,
  SuperscriptPlugin,
} from "@platejs/basic-nodes/react";
import { LinkPlugin } from "@platejs/link/react";
import { BulletedListRules, OrderedListRules } from "@platejs/list-classic";
import {
  BulletedListPlugin,
  ListItemContentPlugin,
  ListItemPlugin,
  ListPlugin,
  NumberedListPlugin,
} from "@platejs/list-classic/react";
import { ChunkingPlugin, TrailingBlockPlugin } from "platejs";
import {
  ContentVisibilityChunk,
  ParagraphPlugin,
  PlateContent,
  createPlatePlugin,
  useEditorRef,
  useEditorSelector,
  useSelected,
  type PlateChunkProps,
  type PlateContentProps,
  type PlateElementProps,
} from "platejs/react";
import { BaseEquationPlugin, BaseInlineEquationPlugin } from "@platejs/math";
import katex from "katex";
import { registerKatex, typesetTexToHtml } from "../equation-typesetting";

// The editor already carries KaTeX statically; share it with the typesetting
// registry so expressions can render synchronously throughout the workspace.
registerKatex(katex);
import { revealElement } from "../scroll-to-element";
import { structuredBlockPlugins } from "./components/StructuredBlocks";
import { StructuredPastePlugin } from "./markdown-paste";
import { ConnectionPastePlugin } from "./connection-paste-plugin";
import { MediaPastePlugin } from "./media-paste-plugin";
import { MarkdownInputRulesPlugin } from "./markdown-input-rules";
import { selectAfterEquation } from "./equation-edits";
import {
  editableConnectionAtPath,
  externalLinkAtPath,
} from "./connection-rules";
import {
  authoredConnectionTargetsOf,
  hasVisibleInlineText,
} from "./writing-document";
import { EquationEditor } from "./components/EquationEditor";
import { AssetImage } from "./components/AssetImage";
import { ImageGalleryFigure } from "./components/ImageGalleryFigure";
import {
  MediaCaption,
  MediaFields,
  MediaFigure,
} from "@perilla/host/editor/components/MediaFigure";
import { useNodeEdits } from "./use-node-edits";
import { useDismissOnOutside } from "./use-dismiss-on-outside";
import {
  browserViewportSize,
  caretPopoverPlacement,
  type PopoverPlacement,
} from "./popover-placement";
import { HeadingLinkButton } from "../HeadingLinkButton";
import { BlockInteractionPlugin } from "./block-interactions";
import { WritingDndPlugin } from "./block-dnd";
import { OBJECT_BLOCK_TYPES } from "./block-edits";
import { AudioPlugin } from "./audio-plugin";
import { audioAnchors } from "../audio-presentation";
import {
  AudioAttachmentProvider,
  AudioAttachmentSlot,
  useAudioAnchor,
} from "../AudioAttachment";

// Content typography lives in writing.css (shared with published pages via
// the publish CLI). Components keep only editor-specific affordances.
const ParagraphElement = (props: PlateElementProps) => (
  <p {...props.attributes}>{props.children}</p>
);

/**
 * Slate invokes `renderChunk` as an ordinary callback, while Plate publishes
 * its default chunk renderer as a compiler-memoized React component. Returning
 * that component as an element gives every changing chunk its own hook
 * boundary; this adapter itself must remain a hook-free callback.
 */
const renderWritingChunk = (props: PlateChunkProps) => (
  <ContentVisibilityChunk {...props} />
);

export const WritingEditable = (
  props: Omit<PlateContentProps, "renderChunk">,
) => {
  const blocks = useEditorSelector((editor) => editor.children, []);
  const anchors = useMemo(() => audioAnchors(blocks), [blocks]);
  return (
    <AudioAttachmentProvider anchors={anchors}>
      <PlateContent {...props} renderChunk={renderWritingChunk} />
    </AudioAttachmentProvider>
  );
};

/**
 * A heading, and the chevron that rolls its section up (the run of blocks
 * under it — use-collapsed-sections.ts). The chevron sits in the reading
 * column's left margin, out of the text flow and out of the document: it is
 * `contentEditable={false}`, so the caret never enters it, and prevents its
 * own mousedown so folding never moves the cursor.
 *
 * It shows on hover, focus, and always on coarse pointers — and it stays
 * while the section is collapsed, foldable or not: a collapsed section's
 * only sign is its chevron, so it can never hide silently, even when what
 * it hid has since been deleted. While hidden it is also inert
 * (pointer-events-none): an invisible control must not be a click target,
 * or a click aimed at the margin folds a section nobody could see coming.
 */
const HeadingElement = (props: PlateElementProps) => {
  const audioHeadingId = useAudioAnchor(props.element);
  const type = String(props.element.type);
  const blockId =
    typeof props.element.blockId === "string" ? props.element.blockId : "";
  const { collapsedIds, toggleSection } = useContext(HeadingSectionContext);
  const connectionUi = useContext(ConnectionUiContext);
  const headingLink = blockId ? connectionUi.headingLink(blockId) : null;
  const collapsed = blockId ? collapsedIds.has(blockId) : false;
  // A structural edit notifies selectors before React refreshes its path
  // maps. Resolve by Plate's document id so inserting or dragging above a
  // heading cannot briefly inspect another block and hide its chevron.
  // Sections are top-level: avoid a full Slate-tree query on every keystroke.
  const foldable = useEditorSelector(
    (editor) => {
      const index =
        typeof props.element.id === "string"
          ? editor.children.findIndex((node) => node.id === props.element.id)
          : editor.api.findPath(props.element)?.[0];
      return index !== undefined && index >= 0
        ? hasSectionContent(editor.children as WritingValue, index)
        : false;
    },
    [props.element],
  );
  const Tag = (
    ["h1", "h2", "h3", "h4", "h5", "h6"].includes(type) ? type : "h3"
  ) as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  return (
    <Tag
      {...props.attributes}
      className="group/heading writing-heading relative scroll-mt-10 rounded-sm outline-none"
      data-heading-block-id={blockId}
      id={blockId ? `heading-${blockId}` : undefined}
      tabIndex={-1}
    >
      {props.children}
      {blockId ? (
        // Out of the line box on purpose: an in-flow non-editable tail would
        // own the heading's line end, and a caret sent there (End, ⌘→)
        // resolves past it into the next block. At its static position the
        // marker still sits right after the words, but the caret's world
        // ends at the text. The reader's marker (WritingArticle) has no
        // caret to serve and stays in flow.
        <span className="absolute select-none" contentEditable={false}>
          {audioHeadingId ? <AudioAttachmentSlot id={audioHeadingId} /> : null}
          <span className="writing-connection-slot">
            <button
              aria-label={LABELS.headingConnectionsAria}
              className="writing-connection-marker"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                connectionUi.openConnections(blockId, event.currentTarget);
              }}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            />
          </span>
          {headingLink ? (
            <span className="writing-heading-editor-copy-action">
              <HeadingLinkButton href={headingLink} />
            </span>
          ) : null}
        </span>
      ) : null}
      {blockId && (foldable || collapsed) ? (
        <span
          className="absolute -left-7 top-0 flex h-[1lh] select-none items-center sm:-left-9"
          contentEditable={false}
        >
          <button
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand section" : "Collapse section"}
            className={`flex h-[22px] w-[22px] items-center justify-center rounded-[7px] text-[11px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink focus:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-nl-accent ${
              collapsed
                ? "pointer-events-auto opacity-100"
                : "pointer-events-none opacity-0 group-hover/heading:pointer-events-auto group-hover/heading:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100"
            }`}
            onClick={() => toggleSection(blockId)}
            onMouseDown={(event) => event.preventDefault()}
            title={collapsed ? "Expand section" : "Collapse section"}
            type="button"
          >
            <span
              aria-hidden="true"
              className={`fa-solid fa-chevron-down transition-transform ${
                collapsed ? "-rotate-90" : ""
              }`}
            />
          </button>
        </span>
      ) : null}
    </Tag>
  );
};

/** Connection words stay inert while editable; their hover bar navigates. */
const ExternalLinkElement = (props: PlateElementProps) => {
  const url = typeof props.element.url === "string" ? props.element.url : "#";
  const page = writingPageFromUrl(url);
  return (
    <a
      {...props.attributes}
      data-writing-link={page?.slug}
      href={url}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => event.preventDefault()}
      rel="noreferrer"
      tabIndex={page ? 0 : undefined}
      title={url}
    >
      {props.children}
    </a>
  );
};

/**
 * What the editor knows about other notes and heading marker controls.
 * Provided by
 * WritingEditor; the defaults make every foreign reference read as broken,
 * which is exactly right for a surface with no workspace.
 */
export type ConnectionUi = {
  loadExcerpt?: LoadExcerpt;
  cardDetails?(target: AuthoredConnectionReference): {
    title: string;
    assetId: string | null;
  };
  followCard?(element: PlateElementProps["element"]): void;
  editCard?(element: PlateElementProps["element"], anchor: HTMLElement): void;
  selfNoteId: string;
  /** Whether this note currently has a heading with the given blockId. */
  hasLocalHeading(blockId: string): boolean;
  resolveTarget: ConnectionTargetResolver;
  /** The note behind a hyperlink's slug — what makes the link a connection. */
  resolveWritingLink: WritingLinkResolver;
  /** The heading marker was clicked: open its connection list there. */
  openConnections(blockId: string, anchor: HTMLElement): void;
  /** The heading's canonical public URL, if this writing is published. */
  headingLink(blockId: string): string | null;
};

export const ConnectionUiContext = createContext<ConnectionUi>({
  selfNoteId: "",
  hasLocalHeading: () => false,
  resolveTarget: () => null,
  resolveWritingLink: () => null,
  openConnections: () => {},
  headingLink: () => null,
});

function ConnectionCard({ element, attributes, children }: PlateElementProps) {
  const ui = useContext(ConnectionUiContext);
  const media = useContext(MediaUiContext);
  const { remove } = useNodeEdits(element);
  const target = authoredConnectionTargetsOf(element)[0];
  const excerpt = element.presentation === "excerpt" && target?.targetBlockId;
  const source =
    excerpt &&
    ui.resolveTarget(target.targetNoteId, excerpt, target.referenceId);
  const details = target && !excerpt ? ui.cardDetails?.(target) : undefined;
  const { ref, arrived } = useMediaArrival<HTMLDivElement>(false);
  const image = useAssetUrl(details?.assetId ?? "", undefined, arrived);
  const actions = (
    <div
      className={
        excerpt ? "writing-excerpt-actions" : "flex justify-end gap-3 text-xs"
      }
    >
      <button
        type="button"
        onClick={(event) => ui.editCard?.(element, event.currentTarget)}
      >
        Edit
      </button>
      <button type="button" onClick={remove}>
        Remove
      </button>
    </div>
  );
  if (excerpt)
    return (
      <div {...attributes}>
        <div contentEditable={false}>
          {source ? (
            <SectionExcerpt
              key={JSON.stringify([target.targetNoteId, excerpt])}
              sourceId={target.targetNoteId}
              blockId={excerpt}
              heading={source.text}
              load={ui.loadExcerpt}
              resolveAsset={media.resolveAsset}
              resolveAudio={media.resolveAudio}
              actions={actions}
              credit={
                <button type="button" onClick={() => ui.followCard?.(element)}>
                  {source.noteTitle} <span aria-hidden="true">↗</span>
                </button>
              }
            />
          ) : (
            <div className="writing-excerpt writing-excerpt-header">
              <span className="writing-excerpt-status">
                Excerpt unavailable.
              </span>
              {actions}
            </div>
          )}
        </div>
        {children}
      </div>
    );
  return (
    <div {...attributes}>
      <div ref={ref} contentEditable={false}>
        <button
          className="writing-connection-card"
          type="button"
          onClick={() => ui.followCard?.(element)}
        >
          <IslandCardContent
            title={details?.title || "Unavailable connection"}
            image={{ src: image.url || undefined, onError: image.invalidate }}
          />
        </button>
        {actions}
      </div>
      {children}
    </div>
  );
}

const ConnectionCardPlugin = createPlatePlugin({
  key: "connection_card",
  node: { isElement: true, isVoid: true, component: ConnectionCard },
});

const InternalReferenceElement = (props: PlateElementProps) => {
  const { selfNoteId, hasLocalHeading, resolveTarget } =
    useContext(ConnectionUiContext);
  const target = authoredConnectionTargetsOf(props.element)[0];
  const targetBlockId = target?.targetBlockId ?? null;
  const targetNoteId = target?.targetNoteId ?? "";
  // Resolution is data-first (the heading indexes), never the DOM.
  const isLocal =
    targetNoteId === selfNoteId &&
    (targetBlockId === null || hasLocalHeading(targetBlockId));
  const foreign =
    target && !isLocal && targetNoteId !== selfNoteId
      ? resolveTarget(targetNoteId, targetBlockId, target.referenceId)
      : null;
  const isBroken = !isLocal && !foreign;
  const title = foreign
    ? foreign.blockId
      ? `${foreign.noteTitle} — ${foreign.text}`
      : foreign.noteTitle
    : undefined;
  return (
    <a
      {...props.attributes}
      aria-disabled={isBroken || undefined}
      data-cross-reference={foreign?.noteId}
      data-internal-reference={isBroken ? undefined : ""}
      data-internal-reference-target={targetBlockId ?? ""}
      data-reference-id={target?.referenceId}
      data-note-link=""
      href="#"
      onClick={(event: MouseEvent<HTMLAnchorElement>) => event.preventDefault()}
      tabIndex={isBroken ? undefined : 0}
      title={title}
    >
      {props.children}
    </a>
  );
};

const ImageElement = (props: PlateElementProps) => {
  const { patch, remove } = useNodeEdits(props.element);
  return (
    <MediaFigure
      attributes={props.attributes}
      className="writing-figure"
      caption={<MediaCaption element={props.element} />}
      details={<MediaFields element={props.element} withAlt />}
      onRemove={remove}
      onResetSize={() => patch({ width: undefined })}
      plateChildren={props.children}
      resizable
    >
      <AssetImage
        className="h-auto w-full rounded-lg border border-nl-line-soft"
        element={props.element}
        loadingLabel="Loading image..."
      />
    </MediaFigure>
  );
};

export const ExternalLinkPlugin = LinkPlugin.extend({
  node: {
    type: "external_link",
  },
})
  .configure({ options: { allowedSchemes: ["http", "https"] } })
  .withComponent(ExternalLinkElement)
  .overrideEditor(({ editor, tf: { insertText } }) => ({
    transforms: {
      insertText(text, options) {
        // Chrome can report a caret drawn beside an inline as the first or
        // last point inside it. Plate supplies the adjacent text nodes, but
        // does not move this already-valid selection before ordinary typing.
        // Escape only those exact edges; every point between them remains
        // normal editable link text.
        const selection = options?.at ? null : editor.selection;
        if (selection && editor.api.isCollapsed()) {
          const link = externalLinkAtPath(
            editor.children as WritingValue,
            selection.focus.path,
          );
          if (link) {
            const escape = editor.api.isStart(selection.focus, link.path)
              ? editor.api.before(link.path)
              : editor.api.isEnd(selection.focus, link.path)
                ? editor.api.after(link.path)
                : null;
            if (escape) editor.tf.select(escape);
          }
        }
        insertText(text, options);
      },
    },
  }));

export const InternalReferencePlugin = createPlatePlugin({
  key: "internal_reference",
  node: {
    isElement: true,
    isInline: true,
    type: "internal_reference",
    component: InternalReferenceElement,
  },
}).overrideEditor(({ editor, tf: { insertText, normalizeNode } }) => ({
  transforms: {
    insertText(text, options) {
      const selection = options?.at ? null : editor.selection;
      if (selection && editor.api.isCollapsed()) {
        const connection = editableConnectionAtPath(
          editor.children as WritingValue,
          selection.focus.path,
        );
        if (connection?.destination.kind === "internal") {
          const escape = editor.api.isStart(selection.focus, connection.path)
            ? editor.api.before(connection.path)
            : editor.api.isEnd(selection.focus, connection.path)
              ? editor.api.after(connection.path)
              : null;
          if (escape) editor.tf.select(escape);
        }
      }
      insertText(text, options);
    },
    normalizeNode([node, path]) {
      // Persisted normalization already rejects a wordless reference. Enforce
      // that same document invariant while editing so no invisible wrapper
      // can keep contributing destination metadata to the live graph.
      if (
        node.type === "internal_reference" &&
        !hasVisibleInlineText(node.children as never)
      ) {
        editor.tf.unwrapNodes({ at: path });
        return;
      }
      normalizeNode([node, path]);
    },
  },
}));

export const ImagePlugin = createPlatePlugin({
  key: "image",
  node: {
    isElement: true,
    isVoid: true,
    type: "image",
    component: ImageElement,
  },
});

export const ImageGalleryPlugin = createPlatePlugin({
  key: "image_gallery",
  node: {
    isElement: true,
    isVoid: true,
    type: "image_gallery",
    component: ImageGalleryFigure,
  },
});

/** The lead image shares its crop and caption treatment with the reader. */
const CoverElement = (props: PlateElementProps) => {
  const { remove } = useNodeEdits(props.element);
  return (
    <MediaFigure
      attributes={props.attributes}
      className="writing-cover"
      caption={<MediaCaption element={props.element} />}
      details={<MediaFields element={props.element} withAlt />}
      onRemove={remove}
      plateChildren={props.children}
      title="Cover image"
    >
      <AssetImage
        className="aspect-video w-full rounded-lg border border-nl-line-soft object-cover"
        element={props.element}
        loadingLabel="Loading cover..."
      />
    </MediaFigure>
  );
};

export const CoverPlugin = createPlatePlugin({
  key: "cover",
  node: {
    isElement: true,
    isVoid: true,
    type: "cover",
    component: CoverElement,
  },
});

/** TeX → KaTeX markup, tolerant of half-typed input while a writer edits.
 *  Through the shared registry, so every surface typesets an expression
 *  once — not once per mounted component. */
const equationMarkup = (texExpression: string, displayMode: boolean) =>
  typesetTexToHtml(texExpression, displayMode);

/**
 * Both equation kinds edit the same way: the node holds only TeX, the
 * rendered form is always what is shown, and clicking it opens the source.
 * A brand-new equation (no TeX yet) opens its editor at once, and one
 * closed while still empty removes itself — normalization would drop it on
 * save anyway (writing-document.ts), so keeping a ghost would only lie.
 */
const useEquationEditing = (props: PlateElementProps) => {
  const editor = useEditorRef();
  const { patch, remove, path } = useNodeEdits(props.element);
  const texExpression =
    typeof props.element.texExpression === "string"
      ? props.element.texExpression
      : "";
  const expansion =
    typeof props.element.expansion === "string" ? props.element.expansion : "";
  const [editing, setEditing] = useState(() => texExpression === "");

  const setTexExpression = (next: string) => {
    patch({ texExpression: next });
  };

  // A blank working may linger on the node while the card is open;
  // save-time normalization drops it (writing-document.ts).
  const setExpansion = (next: string) => {
    patch({ expansion: next });
  };

  const finishEditing = () => {
    setEditing(false);
    if (texExpression.trim()) {
      const at = path();
      // Step past the void, or typing after Done would go nowhere.
      if (at) selectAfterEquation(editor, at);
    } else {
      remove();
    }
    editor.tf.focus();
  };

  // An outside press owns its next caret/focus position. Only Done continues
  // after the equation; dismissal must not redirect toolbar insertion.
  const dismissEditing = () => {
    setEditing(false);
    if (!texExpression.trim()) remove();
  };

  const removeEquation = () => {
    setEditing(false);
    remove();
    editor.tf.focus();
  };

  return {
    texExpression,
    expansion,
    editing,
    openEditor: () => setEditing(true),
    setTexExpression,
    setExpansion,
    finishEditing,
    dismissEditing,
    removeEquation,
  };
};

const EquationElement = (props: PlateElementProps) => {
  const {
    texExpression,
    expansion,
    editing,
    openEditor,
    setTexExpression,
    setExpansion,
    finishEditing,
    dismissEditing,
    removeEquation,
  } = useEquationEditing(props);
  const wrapperRef = useRef<HTMLDivElement>(null);
  // escape: false — the card's own onKeyDown owns Escape.
  useDismissOnOutside(editing, dismissEditing, [wrapperRef], false);
  const editingCardRef = useRef<HTMLDivElement>(null);
  // The card renders in flow below the block, so opening one near the end
  // of the view leaves it under the fold — including its Done row, which
  // the textarea's own focus-scroll never brings up. Both entry points
  // (fresh insert mounts editing, clicking an equation flips it) land here.
  useEffect(() => {
    if (editing && editingCardRef.current) {
      revealElement(editingCardRef.current);
    }
  }, [editing]);
  // Once per expression, not once per render — the editor re-renders on
  // every keystroke anywhere in the writing.
  const markup = useMemo(
    () => equationMarkup(texExpression, true),
    [texExpression],
  );
  // See DividerElement: the caret stepping into the void must be visible.
  const selected = useSelected();
  return (
    <div {...props.attributes}>
      <div contentEditable={false} ref={wrapperRef}>
        {texExpression.trim() ? (
          <div
            className={`writing-equation cursor-pointer rounded-[7px] transition hover:bg-nl-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent ${
              selected ? "ring-2 ring-nl-accent/50" : ""
            }`}
            dangerouslySetInnerHTML={{ __html: markup }}
            onClick={openEditor}
            onKeyDown={(event) => {
              if (event.key === "Enter") openEditor();
            }}
            role="button"
            tabIndex={0}
            title="Edit math"
          />
        ) : (
          <button
            className="my-4 flex w-full items-center justify-center rounded-[7px] border border-dashed border-nl-line px-3 py-2.5 font-writing-ui text-[12.5px] text-nl-ink-3 transition hover:border-nl-accent-ink hover:text-nl-accent-ink"
            onClick={openEditor}
            type="button"
          >
            ∑ Math
          </button>
        )}
        {!editing && expansion.trim() ? (
          // The working hides state, so its mark stays visible — and it is
          // a door, not a sign: it reopens the card where the working lives.
          // -mt cancels .writing-equation's 1.75rem down to the published
          // page's 2px, so editor and reader agree on the mark's seat.
          <div className="-mt-[26px] mb-4 flex justify-center">
            <button
              aria-label={LABELS.editWorkingAria}
              className="flex h-[22px] w-[22px] items-center justify-center rounded-[7px] text-[11px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink"
              onClick={openEditor}
              title={LABELS.editWorkingAria}
              type="button"
            >
              <span aria-hidden="true" className="writing-derivation-mark" />
            </button>
          </div>
        ) : null}
        {editing ? (
          <div className="mb-4 flex justify-center" ref={editingCardRef}>
            <EquationEditor
              displayMode
              expansion={expansion}
              onChange={setTexExpression}
              onDone={finishEditing}
              onExpansionChange={setExpansion}
              onRemove={removeEquation}
              texExpression={texExpression}
            />
          </div>
        ) : null}
      </div>
      {props.children}
    </div>
  );
};

// Placement footprint. Width must match the card's own w-[min(420px,…)];
// height errs tall so the flip happens before clipping would.
const INLINE_EQUATION_EDITOR_WIDTH = 420;
const INLINE_EQUATION_EDITOR_HEIGHT = 140;

const InlineEquationElement = (props: PlateElementProps) => {
  const {
    texExpression,
    editing,
    openEditor,
    setTexExpression,
    finishEditing,
    dismissEditing,
    removeEquation,
  } = useEquationEditing(props);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLSpanElement>(null);
  useDismissOnOutside(editing, dismissEditing, [wrapperRef, cardRef], false);
  // Placed like the link dialog — fixed, clamped, flipping at the visual
  // viewport's edges — and portaled to the writing-app root, since fixed
  // UI inside the editable loses the viewport as its containing block.
  const [popover, setPopover] = useState<{
    placement: PopoverPlacement;
    container: HTMLElement;
  } | null>(null);
  useLayoutEffect(() => {
    if (!editing) {
      setPopover(null);
      return;
    }
    const wrapper = wrapperRef.current;
    setPopover({
      placement: caretPopoverPlacement(
        wrapper?.getBoundingClientRect() ?? null,
        INLINE_EQUATION_EDITOR_HEIGHT,
        browserViewportSize(),
        INLINE_EQUATION_EDITOR_WIDTH,
      ),
      container: wrapper?.closest<HTMLElement>(".writing-app") ?? document.body,
    });
  }, [editing]);
  const markup = useMemo(
    () => equationMarkup(texExpression, false),
    [texExpression],
  );
  return (
    <span {...props.attributes}>
      <span contentEditable={false} ref={wrapperRef}>
        {texExpression.trim() ? (
          <span
            className="cursor-pointer rounded-[5px] px-0.5 transition hover:bg-nl-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent"
            dangerouslySetInnerHTML={{ __html: markup }}
            onClick={openEditor}
            onKeyDown={(event) => {
              if (event.key === "Enter") openEditor();
            }}
            role="button"
            tabIndex={0}
            title="Edit math"
          />
        ) : (
          <button
            className="mx-0.5 rounded-[5px] bg-nl-hover px-1.5 font-writing-ui text-[0.85em] text-nl-ink-3 transition hover:text-nl-accent-ink"
            onClick={openEditor}
            type="button"
          >
            ∑
          </button>
        )}
        {editing && popover
          ? createPortal(
              <span
                className="fixed z-50 block"
                ref={cardRef}
                style={popover.placement}
              >
                <EquationEditor
                  displayMode={false}
                  onChange={setTexExpression}
                  onDone={finishEditing}
                  onRemove={removeEquation}
                  texExpression={texExpression}
                />
              </span>,
              popover.container,
            )
          : null}
      </span>
      {props.children}
    </span>
  );
};

const DividerElement = (props: PlateElementProps) => {
  // Backspace beside a void steps the caret into it before deleting it;
  // without a visible selected state that first step reads as a dead key.
  const selected = useSelected();
  return (
    <div
      {...props.attributes}
      className={selected ? "rounded-sm ring-2 ring-nl-accent/50" : undefined}
      contentEditable={false}
    >
      <hr />
      {props.children}
    </div>
  );
};

export const DividerPlugin = createPlatePlugin({
  key: "divider",
  node: {
    isElement: true,
    isVoid: true,
    type: "divider",
    component: DividerElement,
  },
});

const BreakElement = (props: PlateElementProps) => (
  <span {...props.attributes}>
    <span contentEditable={false}>
      <br />
    </span>
    {props.children}
  </span>
);

export const BreakPlugin = createPlatePlugin({
  key: "break",
  node: {
    isElement: true,
    isInline: true,
    isVoid: true,
    type: "break",
    component: BreakElement,
  },
}).overrideEditor(({ editor }) => ({
  transforms: {
    // Slate's default types a raw "\n"; the document's line break is the
    // break element; normalization repairs any strays already written.
    insertSoftBreak() {
      insertBreakElement(editor);
    },
  },
}));

const BulletedListElement = (props: PlateElementProps) => (
  <ul {...props.attributes}>{props.children}</ul>
);

const NumberedListElement = (props: PlateElementProps) => (
  <ol {...props.attributes}>{props.children}</ol>
);

const ListItemElement = (props: PlateElementProps) => (
  <li {...props.attributes}>{props.children}</li>
);

const ListItemContentElement = (props: PlateElementProps) => (
  <span {...props.attributes}>{props.children}</span>
);

const WritingListPlugin = ListPlugin.configure({
  inputRules: [
    BulletedListRules.markdown({ variant: "-" }),
    BulletedListRules.markdown({ variant: "*" }),
    OrderedListRules.markdown({ variant: "." }),
    OrderedListRules.markdown({ variant: ")" }),
  ],
});

const CodeBlockElement = (props: PlateElementProps) => (
  <pre {...props.attributes} className="writing-code">
    <code>{props.children}</code>
  </pre>
);

export const CodeBlockPlugin = createPlatePlugin({
  key: "code_block",
  node: { isElement: true, type: "code_block", component: CodeBlockElement },
});

export const EmbedPlugin = createPlatePlugin({
  key: "embed",
  node: {
    isElement: true,
    isVoid: true,
    type: "embed",
    component: EmbedElement,
  },
});

/** The math nodes come from Plate's own plugin — the node types, void
 *  behavior, transforms, and `$` input rules are the library's; only the
 *  editing components here are ours. */
export const EquationPlugin = BaseEquationPlugin.withComponent(EquationElement);
export const InlineEquationPlugin = BaseInlineEquationPlugin.withComponent(
  InlineEquationElement,
);

const TrailingProsePlugin = TrailingBlockPlugin.configure({
  options: {
    allow: [...OBJECT_BLOCK_TYPES, "table", "cover"],
  },
});

export const noteEditorPlugins = [
  ParagraphPlugin.withComponent(ParagraphElement),
  H1Plugin.withComponent(HeadingElement),
  H2Plugin.withComponent(HeadingElement),
  H3Plugin.withComponent(HeadingElement),
  H4Plugin.withComponent(HeadingElement),
  H5Plugin.withComponent(HeadingElement),
  H6Plugin.withComponent(HeadingElement),
  BoldPlugin,
  CodePlugin,
  StrikethroughPlugin,
  ItalicPlugin,
  SubscriptPlugin,
  SuperscriptPlugin,
  ExternalLinkPlugin,
  InternalReferencePlugin,
  ConnectionCardPlugin,
  BreakPlugin,
  ImagePlugin,
  ImageGalleryPlugin,
  CoverPlugin,
  AudioPlugin,
  DividerPlugin,
  WritingListPlugin,
  BulletedListPlugin.withComponent(BulletedListElement),
  NumberedListPlugin.withComponent(NumberedListElement),
  ListItemPlugin.withComponent(ListItemElement),
  ListItemContentPlugin.withComponent(ListItemContentElement),
  CodeBlockPlugin,
  EquationPlugin,
  InlineEquationPlugin,
  EmbedPlugin,
  ...structuredBlockPlugins,
  StructuredPastePlugin,
  MediaPastePlugin,
  ConnectionPastePlugin,
  MarkdownInputRulesPlugin,
  BlockInteractionPlugin,
  WritingDndPlugin,
  HeadingSectionPlugin,
  // A void block can never trap the caret at the end of a writing.
  // Media insertion selects this paragraph immediately; normalization also
  // gives older writings ending in a void the same continuation point.
  TrailingProsePlugin,
  // Plate's default chunk of 1000 blocks wraps an imported book-length
  // writing in two or three chunks, so `content-visibility: auto` can skip
  // almost nothing and every keystroke pays layout for the whole document.
  // Chunks of 100 keep off-screen sections out of layout entirely.
  ChunkingPlugin.configure({ options: { chunkSize: 100 } }),
];
