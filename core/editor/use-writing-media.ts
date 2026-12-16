import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import type { RangeRef, TElement, SlateEditor } from "platejs";
import {
  isUnsupportedMedia,
  type AssetRecord,
} from "@writing-system/host/editor/writing-api";
import type { WritingMediaServices } from "./editor-services";
import type { SaveState } from "./use-writing-save";
import type { useInsertionSelection } from "./use-insertion-selection";
import {
  isAcceptedMediaType,
  isAudioType,
  fileMediaType,
  mediaBlockFor,
  type UploadedMedia,
} from "./media-rules";
import {
  appendImageGalleryItems,
  insertImageGallery,
  insertMediaBlock,
  placeCover,
} from "./media-edits";
import { replaceAudio, audioIndex } from "./audio-edits";
import { LABELS } from "@writing-system/host/user-facing-labels";
import type { AudioElement } from "./writing-types";
import { AudioPlugin } from "./audio-plugin";
import { useStableHandler } from "./use-stable-handler";

type MediaPickerIntent =
  | { kind: "audio"; element?: TElement }
  | { kind: "cover" }
  | { kind: "inline" }
  | { kind: "carousel" }
  | { kind: "append-carousel"; element: TElement };

export function useWritingMedia({
  editor,
  noteId,
  services,
  insertionSelection,
  onPickerOpen,
  markDirty,
  setSaveState,
  setMessage,
  canUploadAudio = false,
}: {
  editor: SlateEditor;
  noteId: string;
  services?: WritingMediaServices;
  insertionSelection: ReturnType<typeof useInsertionSelection>;
  onPickerOpen(): void;
  markDirty(): void;
  setSaveState(state: SaveState): void;
  setMessage(message: string): void;
  canUploadAudio?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const pendingUploads = useRef(0);
  const [pickerIntent, setPickerIntent] = useState<MediaPickerIntent | null>(
    null,
  );
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const mediaSelectionRef = useRef<RangeRef | null>(null);
  const alive = useRef(false);
  const releaseMediaSelection = useCallback(() => {
    mediaSelectionRef.current?.unref();
    mediaSelectionRef.current = null;
  }, []);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      releaseMediaSelection();
    };
  }, [releaseMediaSelection]);
  /**
   * The chooser may give focus to its own controls and an upload may take
   * seconds. Plate's range ref keeps the intended insertion point alive
   * through both, including edits that move blocks around it.
   */
  const retainMediaSelection = () => {
    insertionSelection.restore();
    mediaSelectionRef.current?.unref();
    mediaSelectionRef.current = editor.selection
      ? editor.api.rangeRef(editor.selection, { affinity: "forward" })
      : null;
  };

  const requestMediaPicker = useCallback(
    (intent: MediaPickerIntent) => {
      if (intent.kind === "cover" || intent.kind === "append-carousel") {
        mediaSelectionRef.current?.unref();
        mediaSelectionRef.current = null;
      }
      setPickerIntent(intent);
      onPickerOpen();
    },
    [onPickerOpen],
  );

  // The state commit must reach the hidden input's accept/multiple props
  // before the browser opens it; clicking in the choice handler is one
  // render too early and can expose the previous choice's picker contract.
  useEffect(() => {
    if (!pickerIntent || !mediaInputRef.current) return;
    mediaInputRef.current.value = "";
    mediaInputRef.current.click();
  }, [pickerIntent]);

  const restoreMediaSelection = () => {
    const range = mediaSelectionRef.current?.unref() ?? null;
    mediaSelectionRef.current = null;
    if (range) editor.tf.select(range);
  };

  const uploadMediaFiles = async (files: File[], intent: MediaPickerIntent) => {
    if (!services) return;
    const wantsStills =
      intent.kind === "cover" ||
      intent.kind === "carousel" ||
      intent.kind === "append-carousel";
    const selected = (
      intent.kind === "inline" ||
      intent.kind === "cover" ||
      intent.kind === "audio"
        ? files.slice(0, 1)
        : files
    ).map((file) =>
      fileMediaType(file) === file.type
        ? file
        : new File([file], file.name, { type: fileMediaType(file) }),
    );
    const allowed = selected.every(
      (file) =>
        isAcceptedMediaType(file.type) &&
        (!isAudioType(file.type) || canUploadAudio) &&
        (intent.kind !== "audio" || isAudioType(file.type)) &&
        (!wantsStills || file.type.startsWith("image/")),
    );
    if (!allowed || selected.length === 0) {
      mediaSelectionRef.current?.unref();
      mediaSelectionRef.current = null;
      setPickerIntent(null);
      setSaveState("error");
      setMessage(
        intent.kind === "audio"
          ? LABELS.audio.invalid
          : wantsStills
            ? "Choose JPEG, PNG, WebP, or GIF images."
            : "Choose a JPEG, PNG, WebP, or GIF image, or an MP4 video.",
      );
      return;
    }

    pendingUploads.current += 1;
    setUploading(true);
    const uploaded: AssetRecord[] = [];
    try {
      const currentMedia = () => {
        if (intent.kind === "audio" && intent.element) {
          const index = audioIndex(editor, intent.element);
          return editor.children.filter((_, at) => at !== index);
        }
        return intent.kind === "cover"
          ? editor.children.filter((node) => node.type !== "cover")
          : editor.children;
      };
      await services.preflight?.(currentMedia(), selected);
      const analyses: UploadedMedia["audio"][] = [];
      for (const [index, file] of selected.entries()) {
        let analysis: UploadedMedia["audio"];
        if (isAudioType(file.type)) {
          setMessage(LABELS.audio.preparing);
          analysis = await (
            await import("./audio-analysis")
          ).analyzeAudio(file);
          if (!alive.current) throw new Error("Editor closed during analysis");
        }
        analyses.push(analysis);
        setMessage(`Uploading ${index + 1} of ${selected.length}…`);
        const asset = await services.upload(file, noteId);
        uploaded.push(asset);
        if (!alive.current) throw new Error("Editor closed during upload");
        if (wantsStills && !asset.detectedMimeType.startsWith("image/")) {
          throw new Error("A carousel and cover can contain images only.");
        }
      }
      // Settle every attachment before cleanup so a late success cannot recreate a removed link.
      const attachments = await Promise.allSettled(
        uploaded.map((asset) => services.attach(noteId, asset.id)),
      );
      const failed = attachments.find((result) => result.status === "rejected");
      if (failed?.status === "rejected") throw failed.reason;

      const media: UploadedMedia[] = uploaded.map((asset, index) => ({
        assetId: asset.id,
        mimeType: asset.detectedMimeType,
        filename: asset.originalFilename,
        audio: analyses[index],
      }));
      // Include edits made while upload and attachment requests were in flight.
      await services.preflight?.([
        ...currentMedia(),
        ...media.map(mediaBlockFor),
      ]);
      if (!alive.current) throw new Error("Editor closed during upload");
      if (intent.kind === "audio") {
        const audio = mediaBlockFor(media[0]) as AudioElement;
        if (intent.element) replaceAudio(editor, audio, intent.element);
        else {
          restoreMediaSelection();
          insertMediaBlock(editor, media[0]);
        }
      } else if (intent.kind === "cover") {
        const asset = uploaded[0];
        placeCover(editor, {
          id: asset.id,
          originalFilename: asset.originalFilename,
        });
      } else if (intent.kind === "inline") {
        restoreMediaSelection();
        insertMediaBlock(editor, media[0]);
      } else if (intent.kind === "carousel") {
        restoreMediaSelection();
        insertImageGallery(editor, media);
      } else {
        if (!appendImageGalleryItems(editor, intent.element, media)) {
          throw new Error("That carousel is no longer in the writing.");
        }
      }
      markDirty();
    } catch (error) {
      // These assets were created by this unfinished gesture and have not
      // existed outside it. Roll back both bytes and any links made before
      // the failure, so a partial batch cannot quietly consume storage.
      await Promise.allSettled(
        uploaded.map((asset) => services.remove(asset.id)),
      );
      mediaSelectionRef.current?.unref();
      mediaSelectionRef.current = null;
      if (alive.current) {
        setSaveState("error");
        setMessage(
          isUnsupportedMedia(error) &&
            selected.some((file) => isAudioType(file.type))
            ? LABELS.audio.invalid
            : error instanceof Error
              ? error.message
              : "Media upload failed.",
        );
      }
    } finally {
      pendingUploads.current -= 1;
      if (alive.current) {
        setUploading(pendingUploads.current > 0);
        setPickerIntent(null);
      }
      if (mediaInputRef.current) mediaInputRef.current.value = "";
    }
  };

  const onMediaFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const intent = pickerIntent;
    const files = Array.from(event.target.files ?? []);
    if (intent && files.length > 0) void uploadMediaFiles(files, intent);
  };

  const dropAudio = useStableHandler((files: File[]) => {
    if (!canUploadAudio) {
      setMessage(LABELS.audio.unavailable);
      return;
    }
    insertionSelection.capture();
    retainMediaSelection();
    void uploadMediaFiles(files, { kind: "audio" });
  });
  useEffect(() => {
    editor.setOption(AudioPlugin, "onDropFiles", services ? dropAudio : null);
    return () => {
      editor.setOption(AudioPlugin, "onDropFiles", null);
    };
  }, [editor, services, dropAudio]);

  return {
    hasPendingUpload: () => pendingUploads.current > 0,
    uploading,
    pickerIntent,
    mediaInputRef,
    retainMediaSelection,
    restoreMediaSelection,
    releaseMediaSelection,
    requestMediaPicker,
    onMediaFileChange,
  };
}
