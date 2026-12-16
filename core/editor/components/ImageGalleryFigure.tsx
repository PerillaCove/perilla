import { useContext, useEffect, useState } from "react";
import type { TElement } from "platejs";
import { useEditorRef, type PlateElementProps } from "platejs/react";
import type { ImageGalleryElement, ImageGalleryItem } from "../writing-types";
import {
  moveImageGalleryItem,
  removeImageGalleryItem,
  separateImageGallery,
} from "../media-edits";
import { MediaUiContext } from "../media-ui";
import { LABELS } from "@writing-system/host/user-facing-labels";
import { useNodeEdits } from "../use-node-edits";
import { GlassArrowButton } from "../../GlassArrowButton";
import { AssetImage } from "./AssetImage";
import { MediaFigure, MediaEditingControls } from "@writing-system/host/editor/components/MediaFigure";
import { NodeTextField } from "./NodeTextField";

const quietAction = "nl-glass-button media-overlay-action";

export const ImageGalleryFigure = (props: PlateElementProps) => {
  const editor = useEditorRef();
  const { addImagesToGallery, canEditAltText } = useContext(MediaUiContext);
  const { patch, path, remove } = useNodeEdits(props.element);
  const gallery = props.element as unknown as ImageGalleryElement;
  const [activeIndex, setActiveIndex] = useState(0);
  const lastIndex = Math.max(0, gallery.items.length - 1);
  const shownIndex = Math.min(activeIndex, lastIndex);
  const item = gallery.items[shownIndex];

  useEffect(() => {
    if (activeIndex > lastIndex) setActiveIndex(lastIndex);
  }, [activeIndex, lastIndex]);

  if (!item) return null;

  const updateItem = (next: Partial<ImageGalleryItem>) => {
    patch({
      items: gallery.items.map((entry, index) => {
        if (index !== shownIndex) return entry;
        const updated = { ...entry, ...next };
        if ("caption" in next && next.caption === undefined)
          delete updated.caption;
        return updated;
      }),
    });
  };

  const move = (delta: -1 | 1) => {
    moveImageGalleryItem(editor, props.element, shownIndex, delta);
    setActiveIndex(shownIndex + delta);
  };

  return (
    <MediaFigure
      attributes={props.attributes}
      className="writing-carousel"
      caption={
        <NodeTextField
          key={item.assetId}
          inline
          label={LABELS.mediaCaption}
          onCommit={(caption) => updateItem({ caption: caption || undefined })}
          value={item.caption ?? ""}
        />
      }
      details={
        <MediaEditingControls>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {gallery.items.map((galleryItem, index) => (
              <button
                aria-label={LABELS.mediaEditImage(index + 1)}
                className={`h-14 w-14 shrink-0 overflow-hidden rounded-[7px] border bg-nl-bg transition focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent ${
                  index === shownIndex
                    ? "border-nl-accent ring-1 ring-nl-accent"
                    : "border-nl-line hover:border-nl-ink-3"
                }`}
                key={`${galleryItem.assetId}:${index}`}
                onClick={() => setActiveIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                type="button"
              >
                <AssetImage
                  fill
                  className="h-full w-full object-cover"
                  element={galleryItem as unknown as TElement}
                  loadingLabel="…"
                />
              </button>
            ))}
          </div>

          {canEditAltText ? (
            <NodeTextField
              key={`alt:${item.assetId}`}
              label={LABELS.mediaAltText}
              labelHidden
              placeholder={LABELS.mediaAltText}
              onCommit={(alt) => updateItem({ alt })}
              value={item.alt}
            />
          ) : null}

          <div className="mt-2 flex flex-wrap items-center gap-1">
            <button
              className={quietAction}
              disabled={shownIndex === 0}
              onClick={() => move(-1)}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              {LABELS.mediaMoveLeft}
            </button>
            <button
              className={quietAction}
              disabled={shownIndex === lastIndex}
              onClick={() => move(1)}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              {LABELS.mediaMoveRight}
            </button>
            <button
              className={`${quietAction} ml-auto hover:text-nl-danger`}
              onClick={() =>
                removeImageGalleryItem(editor, props.element, shownIndex)
              }
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              {LABELS.mediaRemoveImage}
            </button>
          </div>
        </MediaEditingControls>
      }
      headerActions={
        <>
          {addImagesToGallery ? (
            <button
              className={quietAction}
              onClick={() => addImagesToGallery(props.element)}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              {LABELS.mediaAddImages}
            </button>
          ) : null}
          <button
            className={quietAction}
            onClick={() => {
              const at = path();
              if (at) separateImageGallery(editor, at);
            }}
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            {LABELS.mediaSeparateImages}
          </button>
        </>
      }
      onRemove={remove}
      plateChildren={props.children}
      title={LABELS.mediaCarouselTitle(gallery.items.length)}
    >
      <div className="relative overflow-hidden rounded-lg border border-nl-line-soft">
        <AssetImage
          className="block h-auto w-full"
          element={item as unknown as TElement}
          loadingLabel={LABELS.mediaLoadingImage}
        />
        <GlassArrowButton
          data-media-playback=""
          direction="previous"
          aria-label={LABELS.previousImage}
          className="absolute left-2 top-1/2 -translate-y-1/2"
          disabled={shownIndex === 0}
          onClick={() => setActiveIndex(shownIndex - 1)}
          onMouseDown={(event) => event.preventDefault()}
          type="button"
        />
        <GlassArrowButton
          data-media-playback=""
          direction="next"
          aria-label={LABELS.nextImage}
          className="absolute right-2 top-1/2 -translate-y-1/2"
          disabled={shownIndex === lastIndex}
          onClick={() => setActiveIndex(shownIndex + 1)}
          onMouseDown={(event) => event.preventDefault()}
          type="button"
        />
        <span className="absolute bottom-2 right-2 rounded-[7px] border border-nl-line bg-nl-panel px-2 py-0.5 font-writing-ui text-[11px] font-medium text-nl-ink-2 shadow-nl">
          {shownIndex + 1} / {gallery.items.length}
        </span>
      </div>
    </MediaFigure>
  );
};
