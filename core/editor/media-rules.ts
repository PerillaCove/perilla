/**
 * The media a writing can hold, and what each kind becomes in the document.
 *
 * The host stores the bytes. The document holds asset IDs and metadata.
 */

import type { EditorElement, ImageGalleryItem } from "./writing-types";
import { ACCEPTED_MEDIA_TYPES } from "@writing-system/host/contracts";
export { ACCEPTED_MEDIA_TYPES, type AcceptedMediaType } from "@writing-system/host/contracts";

const accepted = new Set<string>(ACCEPTED_MEDIA_TYPES);

/** The `accept` attribute for the media file picker. */
export const MEDIA_FILE_ACCEPT = ACCEPTED_MEDIA_TYPES.join(",");
export const AUDIO_FILE_ACCEPT =
  ".m4a,.mp3,.wav,audio/mp4,audio/x-m4a,audio/mpeg,audio/wav,audio/x-wav";
export const isAudioType = (type: string) => type.startsWith("audio/");
export const fileMediaType = (file: Pick<File, "name" | "type">) => {
  const aliases: Record<string, string> = {
    "audio/x-m4a": "audio/mp4",
    "audio/m4a": "audio/mp4",
    "audio/x-wav": "audio/wav",
    "audio/wave": "audio/wav",
    "audio/mp3": "audio/mpeg",
  };
  if (file.type) return aliases[file.type] ?? file.type;
  const extensions: Record<string, string> = {
    m4a: "audio/mp4",
    mp3: "audio/mpeg",
    wav: "audio/wav",
  };
  return extensions[file.name.split(".").at(-1)?.toLowerCase() ?? ""] ?? "";
};

export const ACCEPTED_IMAGE_TYPES = ACCEPTED_MEDIA_TYPES.filter((type) =>
  type.startsWith("image/"),
);

export const IMAGE_FILE_ACCEPT = ACCEPTED_IMAGE_TYPES.join(",");

export const isAcceptedMediaType = (mimeType: string) => accepted.has(mimeType);

export const isVideoType = (mimeType: string) => mimeType.startsWith("video/");

export type UploadedMedia = {
  assetId: string;
  mimeType: string;
  filename: string | null;
  audio?: { duration: number; peaks: number[] };
};

/**
 * A still becomes an image node. A video uses the registry's video embed
 * so the publisher can find its asset ID when collecting referenced files.
 */
export const mediaBlockFor = (media: UploadedMedia): EditorElement => {
  if (isAudioType(media.mimeType)) {
    if (!media.audio)
      throw new Error("Audio analysis is required before insertion");
    return {
      type: "audio",
      assetId: media.assetId,
      ...media.audio,
      children: [{ text: "" }],
    };
  }
  if (isVideoType(media.mimeType)) {
    return {
      type: "embed",
      component: "video",
      props: {
        assetId: media.assetId,
        ...(media.filename ? { title: media.filename } : {}),
      },
      children: [{ text: "" }],
    };
  }

  return {
    type: "image",
    assetId: media.assetId,
    alt: "",
    caption: "",
    children: [{ text: "" }],
  };
};

export const galleryItemFor = (media: UploadedMedia): ImageGalleryItem => ({
  assetId: media.assetId,
  alt: "",
});

/** Choosing Carousel is semantic intent, even when the picker returns one still. */
export const imageGalleryBlockFor = (
  media: UploadedMedia[],
): EditorElement | null => {
  const stills = media.filter((item) => item.mimeType.startsWith("image/"));
  if (stills.length === 0) return null;
  return {
    type: "image_gallery",
    items: stills.map(galleryItemFor),
    children: [{ text: "" }],
  };
};

/** The cover node an uploaded still becomes (placement: media-edits.ts). */
export const coverBlockFor = (
  media: Pick<UploadedMedia, "assetId" | "filename">,
): EditorElement => ({
  type: "cover",
  assetId: media.assetId,
  alt: "",
  children: [{ text: "" }],
});
