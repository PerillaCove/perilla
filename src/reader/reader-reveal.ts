import { scrollToElement } from "../features/writing/scroll-to-element";
import type { WritingDestination } from "../features/writing/writing-position";
import { flashElement } from "./flash-element";

/** Scope every lookup to the live article: the hidden static copy has the same IDs. */
export function readerDestinationElement(
  container: HTMLElement,
  destination: WritingDestination,
): HTMLElement | null {
  switch (destination.kind) {
    case "root":
      return container.querySelector("h1");
    case "heading":
      return container.querySelector(
        `[data-heading-block-id="${CSS.escape(destination.blockId)}"]`,
      );
    case "reference":
      return container.querySelector(
        `[data-reference-id="${CSS.escape(destination.referenceId)}"]`,
      );
    case "anchor":
      return container.querySelector(`#${CSS.escape(destination.anchor)}`);
    case "path":
      return container.querySelector(
        `[data-connection-path="${destination.path.join(".")}"]`,
      );
  }
}

export function revealReaderDestination(
  container: HTMLElement | null,
  destination: WritingDestination,
  flash = true,
): boolean {
  const target = container && readerDestinationElement(container, destination);
  if (!target) return false;
  scrollToElement(target);
  if (flash) flashElement(target);
  return true;
}
