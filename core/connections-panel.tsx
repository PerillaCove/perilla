import { writingViewStorage } from "./view-storage";
/**
 * Shared sizing chrome for the editor and reader's outgoing connection graph.
 * Listed in tailwind.reader.config.js; a class used only here still reaches
 * published pages.
 */

import {
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

import { restorePanelLabels } from "@writing-system/host/user-facing-labels";

const PANEL_MIN_WIDTH = 240;
const PANEL_MAX_WIDTH = 720;
export const PANEL_DEFAULT_WIDTH = 288;
/**
 * A connected graph starts with the full docked width available to it.
 */
export const PANEL_CONNECTED_DEFAULT_WIDTH = PANEL_MAX_WIDTH;

const clampPanelWidth = (width: number) =>
  Math.min(PANEL_MAX_WIDTH, Math.max(PANEL_MIN_WIDTH, Math.round(width)));

/**
 * The drag both grab edges run. Each is the panel's *inner* edge, so pulling
 * toward the writing — left beside it, up below it — is what grows the
 * panel; `onGrow` receives that growth in pixels per move, and `onEnd` fires
 * once when the pointer lifts. The moves write styles directly and only the
 * end commits state: a drag beside a book-length writing must not re-render
 * the whole surface per pointer event.
 */
const dragFromEdge = (
  event: ReactPointerEvent<HTMLElement>,
  axis: "x" | "y",
  onGrow: (grew: number) => void,
  onEnd: () => void,
) => {
  event.preventDefault();
  const start = axis === "x" ? event.clientX : event.clientY;
  const onMove = (move: globalThis.PointerEvent) => {
    onGrow(start - (axis === "x" ? move.clientX : move.clientY));
  };
  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    onEnd();
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
};

/**
 * A draggable width for the connections panel, persisted per surface. The
 * shell consumes it as a CSS variable in its grid template; the handle sits
 * on the panel's inner edge. Double-click restores the surface's default.
 * Until a width is chosen (dragged or reset — i.e. stored), the panel
 * follows `defaultWidth`, which is connection-aware and can change as
 * writings swap in place.
 */
export const useConnectionPanelWidth = (
  storageKey: string,
  defaultWidth: number,
) => {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return writingViewStorage.getItem(`${storageKey}-collapsed`) === "true";
    } catch {
      return false;
    }
  });
  const toggleCollapsed = useCallback(() => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      writingViewStorage.setItem(`${storageKey}-collapsed`, String(next));
    } catch {
      // The panel can still toggle when preferences cannot be stored.
    }
  }, [collapsed, storageKey]);

  const [chosenWidth, setWidth] = useState<number | null>(() => {
    try {
      const stored = Number(writingViewStorage.getItem(storageKey));
      return stored ? clampPanelWidth(stored) : null;
    } catch {
      return null;
    }
  });
  const width = chosenWidth ?? clampPanelWidth(defaultWidth);

  const apply = useCallback(
    (next: number) => {
      const clamped = clampPanelWidth(next);
      setWidth(clamped);
      try {
        writingViewStorage.setItem(storageKey, String(clamped));
      } catch {
        // Preference only; losing it costs a redrag.
      }
    },
    [storageKey],
  );

  // The element carrying `--nl-connections-w` — the drag writes the variable
  // there directly, so only its release re-renders the surface.
  const containerRef = useRef<HTMLDivElement | null>(null);

  const onHandlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const startWidth = width;
      let live = startWidth;
      dragFromEdge(
        event,
        "x",
        (grew) => {
          live = clampPanelWidth(startWidth + grew);
          containerRef.current?.style.setProperty(
            "--nl-connections-w",
            `${live}px`,
          );
        },
        () => apply(live),
      );
    },
    [apply, width],
  );

  return {
    collapsed,
    toggleCollapsed,
    width,
    containerRef,
    onHandlePointerDown,
    resetWidth: () => apply(defaultWidth),
  };
};

/** Reopens the desktop panel from the writing's upper-right corner. */
export const RestoreConnectionsButton = ({
  panelId,
  alternate = false,
  onClick,
}: {
  panelId: string;
  alternate?: boolean;
  onClick(): void;
}) => {
  const { title, label } = restorePanelLabels(alternate);
  return (
    <button
      aria-controls={panelId}
      aria-expanded={false}
      aria-label={title}
      className="absolute right-4 top-[62px] z-20 hidden h-[30px] items-center gap-1.5 rounded-[7px] border border-nl-line bg-nl-bg px-2.5 text-xs font-medium text-nl-ink-2 shadow-nl transition hover:bg-nl-hover hover:text-nl-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection lg:flex"
      onClick={onClick}
      title={title}
      type="button"
    >
      <i aria-hidden="true" className="fa-solid fa-chevron-left" />
      {label}
    </button>
  );
};

/** The grab edge itself — a hairline that reveals on hover. */
export const PanelResizeHandle = ({
  onPointerDown,
  onReset,
}: {
  onPointerDown(event: ReactPointerEvent<HTMLElement>): void;
  onReset(): void;
}) => (
  <div
    aria-hidden="true"
    className="absolute inset-y-0 left-0 z-10 hidden w-[5px] cursor-col-resize transition-colors hover:bg-nl-connection-soft active:bg-nl-connection-soft lg:block"
    onDoubleClick={onReset}
    onPointerDown={onPointerDown}
  />
);

/** Short enough to be worth folding away, tall enough to still be a panel. */
const FOLD_MIN_HEIGHT = 140;
const clampFoldHeight = (height: number) =>
  Math.min(
    // Never so tall that the writing itself is gone.
    Math.round(window.innerHeight * 0.85),
    Math.max(FOLD_MIN_HEIGHT, Math.round(height)),
  );

/**
 * The height of the fold the panel becomes below lg, dragged from its top
 * edge and remembered per surface — the same choice the width handle offers
 * beside the writing, on the axis that means something below it.
 *
 * Null until someone drags it: a fold nobody has sized carries no height of
 * its own, so the stylesheet's share of the viewport governs, and governs
 * again after a double-tap. Surfaces read `height` into the `--nl-fold-h`
 * custom property so the value can carry a CSS fallback and be dropped
 * entirely at lg, where the panel is a column again.
 */
export const useConnectionFoldHeight = (storageKey: string) => {
  const foldRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<number | null>(() => {
    try {
      const stored = Number(writingViewStorage.getItem(storageKey));
      return stored ? clampFoldHeight(stored) : null;
    } catch {
      return null;
    }
  });

  const apply = useCallback(
    (next: number | null) => {
      const clamped = next === null ? null : clampFoldHeight(next);
      setHeight(clamped);
      try {
        if (clamped === null) writingViewStorage.removeItem(storageKey);
        else writingViewStorage.setItem(storageKey, String(clamped));
      } catch {
        // Preference only; losing it costs a redrag.
      }
    },
    [storageKey],
  );

  const onHandlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const fold = foldRef.current;
      if (!fold) return;
      // Measured, not read from state: until the first drag the height is
      // the stylesheet's, and that is what the drag continues from.
      const startHeight = fold.getBoundingClientRect().height;
      let live = startHeight;
      dragFromEdge(
        event,
        "y",
        (grew) => {
          live = clampFoldHeight(startHeight + grew);
          fold.style.setProperty("--nl-fold-h", `${live}px`);
        },
        () => apply(live),
      );
    },
    [apply],
  );

  return {
    foldRef,
    height,
    onHandlePointerDown,
    resetHeight: () => apply(null),
  };
};

/**
 * The fold's one motion, both directions: a brief height animation so the
 * panel steps in and out of the viewport instead of blinking — the GRAPH
 * bar's toggle and a graph pill's step-aside share it. Reduced motion
 * swaps instantly. The close animation finishes before `close` unmounts
 * the fold, so the display toggle never fights it.
 */
const FOLD_DURATION_MS = 180;
const FOLD_MOTION: KeyframeAnimationOptions = {
  duration: FOLD_DURATION_MS,
  easing: "ease-out",
};

const COLUMN_QUERY = "(min-width: 1024px)";
export const foldIsColumn = () => window.matchMedia(COLUMN_QUERY).matches;
const subscribeColumn = (notify: () => void) => {
  const query = window.matchMedia(COLUMN_QUERY);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
export const useConnectionColumn = () =>
  useSyncExternalStore(subscribeColumn, foldIsColumn, () => false);

const foldAnimatable = (fold: HTMLElement | null): fold is HTMLElement =>
  fold !== null &&
  typeof fold.animate === "function" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const animateFoldHeight = (
  fold: HTMLElement,
  keyframes: Keyframe[],
  onDone?: () => void,
) => {
  fold.style.overflow = "hidden";
  const animation = fold.animate(keyframes, FOLD_MOTION);
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    animation.cancel();
    fold.style.overflow = "";
    onDone?.();
  };
  animation.onfinish = finish;
  animation.oncancel = finish;
  // A hidden or throttled document can starve animation events, and the
  // errand — above all a close — must complete regardless.
  window.setTimeout(finish, FOLD_DURATION_MS + 80);
};

/**
 * At lg and up the element is the always-open panel column, not a fold,
 * and a close request means nothing at all — a pill click there travels
 * without touching the panel.
 */
export const closeFoldSmoothly = (
  fold: HTMLElement | null,
  close: () => void,
) => {
  if (foldIsColumn()) return;
  if (!foldAnimatable(fold)) {
    close();
    return;
  }
  animateFoldHeight(
    fold,
    [{ height: `${fold.getBoundingClientRect().height}px` }, { height: "0px" }],
    close,
  );
};

/**
 * Call right after flipping the fold's open state: the animation waits a
 * frame for that flip to commit, then rises from nothing to the height the
 * stylesheet or a remembered drag just gave the fold.
 */
export const openFoldSmoothly = (fold: HTMLElement | null) => {
  requestAnimationFrame(() => {
    if (foldIsColumn() || !foldAnimatable(fold)) return;
    animateFoldHeight(fold, [
      { height: "0px" },
      { height: `${fold.getBoundingClientRect().height}px` },
    ]);
  });
};

/**
 * The fold's grab edge — the horizontal twin of PanelResizeHandle, drawn
 * rather than hidden because a thumb needs something to aim at. `touch-none`
 * is load-bearing: without it the browser scrolls the page instead of
 * sending the pointer moves the drag is made of.
 */
export const FoldResizeHandle = ({
  onPointerDown,
  onReset,
}: {
  onPointerDown(event: ReactPointerEvent<HTMLElement>): void;
  onReset(): void;
}) => (
  <div
    aria-hidden="true"
    className="group flex h-4 shrink-0 cursor-row-resize touch-none items-center justify-center lg:hidden"
    onDoubleClick={onReset}
    onPointerDown={onPointerDown}
  >
    <span className="h-[3px] w-9 rounded-full bg-nl-line transition-colors group-active:bg-nl-connection" />
  </div>
);

/** Names the other note a connection end lives in. */
export const NoteChip = ({ children }: { children: ReactNode }) => (
  <span className="max-w-[110px] shrink-0 truncate rounded-full border border-dashed border-nl-line px-1.5 py-px text-[10px] font-medium text-nl-ink-3 lg:text-[11px]">
    {children}
  </span>
);
