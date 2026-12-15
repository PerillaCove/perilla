import { createContext } from "react";

export type ImageHandoff = { assetId: string; src: string };
export const ImageHandoffContext = createContext<ImageHandoff | undefined>(
  undefined,
);

/** Only public publication images may cross route lifetimes. */
export function publicImageIdentity(src: string) {
  let path = src;
  if (typeof location !== "undefined" && path.startsWith(location.origin + "/"))
    path = path.slice(location.origin.length);
  return /^\/writing\/_assets\/([\w-]+)(?:\/r1\/\d+\.webp)?$/.exec(path)?.[1];
}
