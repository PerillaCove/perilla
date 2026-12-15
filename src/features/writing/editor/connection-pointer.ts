/** Touch has no hover path into the connection bar, so it stays tap-pinned. */
export const connectionPointerCanHover = (pointerType: string): boolean =>
  pointerType !== "touch";
