import { createContext } from "react";

export type ImageHandoff = { assetId: string; src: string };
export const ImageHandoffContext = createContext<ImageHandoff | undefined>(
  undefined,
);

// Browser object URLs belong to the open draft.
export const publicImageIdentity = (_src: string) => undefined;
