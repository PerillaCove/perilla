import { createContext } from "react";
import type { AssetResolver } from "./editor-services";
import type { TElement } from "platejs";

/** Media nodes use only the capabilities supplied by their editor host. */
export type MediaUi = {
  canInsertEmbeds?: boolean;
  canEditAltText?: boolean;
  resolveAsset?: AssetResolver;
  resolveAudio?: AssetResolver;
  replaceAudio?(element: TElement): void;
  addImagesToGallery?(element: TElement): void;
};

export const MediaUiContext = createContext<MediaUi>({});

export const MediaEditingContext = createContext(false);
