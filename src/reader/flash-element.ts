/**
 * The published page's half of the shared navigation feedback: in the
 * editor Plate stamps and clears [data-nav-highlight]; here, with no Plate,
 * the reader does both itself. The paint has one home — writing.css — so
 * the arrival looks the same on every surface.
 */

import { NAV_FLASH_MS } from "../features/writing/navigation-flash";

const timers = new WeakMap<HTMLElement, number>();

export const flashElement = (element: HTMLElement) => {
  const pending = timers.get(element);
  if (pending !== undefined) window.clearTimeout(pending);
  element.removeAttribute("data-nav-highlight");
  // The reflow between the two writes is what restarts the animation on a
  // repeat visit; without it the browser coalesces them into no change.
  void element.offsetWidth;
  element.setAttribute("data-nav-highlight", "true");
  timers.set(
    element,
    window.setTimeout(() => {
      element.removeAttribute("data-nav-highlight");
      timers.delete(element);
    }, NAV_FLASH_MS),
  );
};
