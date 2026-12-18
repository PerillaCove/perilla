import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

// Bring a scrolled-away opening back at the same pace as the text folds.
// A separate scroll animation can drift by a screen on a long passage.
function followCollapse(panel: HTMLElement) {
  const excerpt = panel.closest("blockquote");
  const viewport = panel.closest<HTMLElement>(".writing-scroll");
  if (!excerpt || !viewport) return;
  const hidden =
    viewport.getBoundingClientRect().top - excerpt.getBoundingClientRect().top;
  if (hidden <= 0) return;
  const height = panel.getBoundingClientRect().height;
  if (!height) return;
  const top = viewport.scrollTop;
  const observer = new ResizeObserver(([{ contentRect }]) => {
    viewport.scrollTop = top - hidden * (1 - contentRect.height / height);
  });
  observer.observe(panel);
  return () => observer.disconnect();
}

export function ExcerptContinuation({ children }: { children(): ReactNode }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"closed" | "open" | "closing">("closed");
  const expanded = phase === "open";

  useLayoutEffect(() => {
    const panel = ref.current;
    if (phase !== "closing" || !panel) return;
    const fold = panel
      .getAnimations?.()
      .find(
        (animation) =>
          animation instanceof CSSTransition &&
          animation.transitionProperty === "grid-template-rows",
      );
    if (!fold) {
      setPhase("closed");
      panel.closest("blockquote")?.scrollIntoView?.({ block: "nearest" });
      return;
    }

    const stopFollowing = followCollapse(panel);
    fold.onfinish = fold.oncancel = () => setPhase("closed");
    return () => {
      fold.onfinish = fold.oncancel = null;
      stopFollowing?.();
    };
  }, [phase]);

  return (
    <>
      <div
        className="writing-excerpt-continuation"
        id={id}
        ref={ref}
        {...(!expanded && { inert: "" })}
      >
        <div>{phase !== "closed" && children()}</div>
      </div>
      <button
        className="writing-excerpt-toggle"
        type="button"
        aria-controls={id}
        aria-expanded={expanded}
        onClick={() => setPhase(expanded ? "closing" : "open")}
      >
        {expanded ? "Collapse" : "Expand"}
      </button>
    </>
  );
}
