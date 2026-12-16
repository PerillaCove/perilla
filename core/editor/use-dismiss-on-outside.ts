import { useEffect, useRef, type RefObject } from "react";

/**
 * Light dismissal for the editor's popovers: a pointer press anywhere outside
 * the popover closes it, and so does Escape.
 *
 * `regions` are the elements the popover owns — the panel itself and its
 * trigger. Including the trigger is what makes clicking it toggle rather than
 * dismiss-then-reopen, since the press outside fires before the click.
 */
export const useDismissOnOutside = (
  open: boolean,
  onDismiss: () => void,
  regions: ReadonlyArray<RefObject<HTMLElement | null>>,
  /** Escape dismisses too, by default. A popover whose Escape carries a
   *  ladder of meanings — the outline yields to the find bar and clears
   *  its search first — passes false and owns the key itself. */
  escape = true,
) => {
  // Read through a ref so an inline callback or a fresh array literal does not
  // resubscribe the listeners on every render.
  const latest = useRef({ onDismiss, regions });
  latest.current = { onDismiss, regions };

  useEffect(() => {
    if (!open) return;

    let outsidePointer: number | null = null;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      const inside =
        target instanceof Node &&
        latest.current.regions.some((region) =>
          region.current?.contains(target),
        );
      outsidePointer = inside ? null : event.pointerId;
    };
    // Let the browser place the next caret before a React commit can restore
    // Slate's previous DOM selection. Cancellation also ends a touch gesture.
    const onPointerEnd = (event: PointerEvent) => {
      if (outsidePointer !== event.pointerId) return;
      outsidePointer = null;
      latest.current.onDismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") latest.current.onDismiss();
    };

    // Capture, so a handler that stops propagation cannot strand the popover.
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerEnd, true);
    document.addEventListener("pointercancel", onPointerEnd, true);
    if (escape) document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerEnd, true);
      document.removeEventListener("pointercancel", onPointerEnd, true);
      if (escape) document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [escape, open]);
};
