/**
 * Every travel-to-a-heading or prose scroll on the writing surfaces goes through
 * here: the connections panel and graph, the inline reference pills, the
 * published article's anchor links, and the reader's deep-link landing.
 *
 * The glide is our own requestAnimationFrame tween rather than native
 * `scrollIntoView({ behavior: "smooth" })`, which Chrome silently cancels
 * mid-flight when layout shifts under it (images sizing in, the reader
 * swapping chrome) — leaving the reader stranded a few pixels in. A
 * navigation must always arrive; reduced-motion users arrive instantly.
 *
 * Navigation aligns the target just below the viewport's top edge, within the
 * available scroll space. Find centers its matching range; `revealElement`
 * only nudges downward until a newly opened card's bottom edge is in view.
 */

const DURATION_MS = 320;
const NAVIGATION_TOP_MARGIN = 32;
const REVEAL_MARGIN = 16;

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/** The nearest ancestor that actually scrolls, else the document. */
const scrollContainerOf = (element: Element): Element => {
  let node = element.parentElement;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight
    ) {
      return node;
    }
    node = node.parentElement;
  }
  return document.scrollingElement ?? document.documentElement;
};

type ActiveGlide = {
  fallback: number | null;
  frame: number | null;
};

// One glide per container; starting a new one abandons every part of the old.
const activeGlides = new WeakMap<Element, ActiveGlide>();

const abandonGlide = (container: Element) => {
  const glide = activeGlides.get(container);
  if (!glide) return;
  activeGlides.delete(container);
  if (glide.frame !== null) cancelAnimationFrame(glide.frame);
  if (glide.fallback !== null) window.clearTimeout(glide.fallback);
};

/** Stop an in-flight shared glide before a host restores its own viewport. */
export const cancelScrollAnimation = (container: Element) =>
  abandonGlide(container);

// The destination is re-measured every frame, not captured once: images
// and fonts settling in can shift layout mid-glide, and the promise here
// is arriving at the element, not at where it stood when the glide began.
const glideTo = (
  container: Element,
  targetTop: () => number,
  duration = DURATION_MS,
) => {
  abandonGlide(container);

  const from = container.scrollTop;
  if (
    duration <= 0 ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.visibilityState === "hidden" ||
    Math.abs(targetTop() - from) < 2
  ) {
    container.scrollTop = targetTop();
    return;
  }

  const start = performance.now();
  const glide: ActiveGlide = { fallback: null, frame: null };
  activeGlides.set(container, glide);
  const step = (now: number) => {
    if (activeGlides.get(container) !== glide) return;
    const progress = Math.min((now - start) / duration, 1);
    container.scrollTop = from + (targetTop() - from) * easeOutCubic(progress);
    if (progress < 1) {
      glide.frame = requestAnimationFrame(step);
    } else {
      activeGlides.delete(container);
      if (glide.fallback !== null) window.clearTimeout(glide.fallback);
    }
  };
  glide.frame = requestAnimationFrame(step);

  // Frames pause when the page loses visibility mid-glide; arriving is the
  // promise, so a paused glide is finished by force shortly after its time.
  glide.fallback = window.setTimeout(() => {
    if (activeGlides.get(container) !== glide) return;
    activeGlides.delete(container);
    if (glide.frame !== null) cancelAnimationFrame(glide.frame);
    container.scrollTop = targetTop();
  }, duration + 250);
};

const alignInView = (
  element: Element,
  measure: () => DOMRect,
  alignment: "start" | "center",
  options?: { duration?: number },
) => {
  // A skipped content-visibility chunk may not contribute its real height
  // yet. Lay out the destination before deciding which ancestor can scroll.
  measure();
  const container = scrollContainerOf(element);
  glideTo(
    container,
    () => {
      const containerTop =
        container === (document.scrollingElement ?? document.documentElement)
          ? 0
          : container.getBoundingClientRect().top;
      const elementRect = measure();
      const viewport = container.clientHeight;
      const margin = parseFloat(getComputedStyle(element).scrollMarginTop);
      return Math.max(
        0,
        Math.min(
          container.scrollTop +
            (elementRect.top - containerTop) -
            (alignment === "center"
              ? (viewport - elementRect.height) / 2
              : margin > 0
                ? margin
                : NAVIGATION_TOP_MARGIN),
          container.scrollHeight - viewport,
        ),
      );
    },
    options?.duration,
  );
};

export const scrollToElement = (
  element: Element,
  options?: { duration?: number },
) =>
  alignInView(element, () => element.getBoundingClientRect(), "start", options);

/** Find can land deep within a paragraph; its enclosing element is too broad. */
export const scrollToRange = (range: Range) => {
  const element = range.startContainer.parentElement;
  if (!element) return;
  const measure = () => {
    // A Range can measure zero inside a skipped content-visibility chunk.
    element.getBoundingClientRect();
    return range.getBoundingClientRect();
  };
  alignInView(element, measure, "center");

  // A late web font can rewrap a long paragraph even after the glide ends.
  // Correct that arrival only while this is still the user's Find action.
  const doc = element.ownerDocument;
  if (doc.fonts?.status !== "loading") return;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const options = { signal: controller.signal, capture: true, passive: true };
  for (const event of ["wheel", "pointerdown", "keydown"]) {
    doc.addEventListener(event, cancel, options);
  }
  doc.fonts.addEventListener(
    "loadingdone",
    () => {
      cancel();
      if (element.isConnected)
        alignInView(element, measure, "center", { duration: 0 });
    },
    options,
  );
  return cancel;
};

/** How far down a scroll must travel for an element's bottom edge to clear
 *  the viewport with a breathing margin — 0 when it is already in view
 *  (revealing never scrolls up), clamped to the scroll space that exists. */
export const revealScrollDelta = (
  elementBottom: number,
  viewportBottom: number,
  scrollRemaining: number,
  margin = REVEAL_MARGIN,
): number =>
  Math.max(
    0,
    Math.min(elementBottom + margin - viewportBottom, scrollRemaining),
  );

export const revealElement = (element: Element) => {
  const container = scrollContainerOf(element);
  // The document's rect top is minus its own scroll; its viewport starts at 0.
  const viewportTop = () =>
    container === (document.scrollingElement ?? document.documentElement)
      ? 0
      : container.getBoundingClientRect().top;
  glideTo(
    container,
    () =>
      container.scrollTop +
      revealScrollDelta(
        element.getBoundingClientRect().bottom,
        viewportTop() + container.clientHeight,
        container.scrollHeight - container.clientHeight - container.scrollTop,
      ),
  );
};
