import {
  useEffect,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { createPortal } from "react-dom";
import { useStableHandler } from "./editor/use-stable-handler";
import {
  browserViewportSize,
  caretPopoverPlacement,
  observePopoverViewport,
} from "./editor/popover-placement";
import type { AssetResolver } from "./editor/editor-services";
import { IslandCardContent } from "./IslandCardContent";
import { LABELS } from "@writing-system/host/user-facing-labels";
import "@writing-system/host/connection-preview.css";

const CONNECTION_PREVIEW_WIDTH = 320;

export type ConnectionPreviewDetails = {
  title: string;
  sameIsland?: boolean;
  graphNodeId?: string;
  imageUrl?: string | null;
  imageKey?: string | null;
  loadImage?(): Promise<string>;
  imageFailed?(): void;
  href?: string;
  onNavigate(image?: HTMLImageElement | null): void;
  retainForTransition?: boolean;
  onPrepare?(): void;
  onEdit?(): void;
  onRemove?(): void;
};

/** The host resolver owns reuse and invalidation across previews and rendered media. */
export function usePreviewAssetUrls(resolve?: AssetResolver) {
  return useMemo(
    () => ({
      load: async (id: string) => (await resolve?.(id))?.url ?? "",
      invalidate: (id: string) => resolve?.invalidate?.(id),
    }),
    [resolve],
  );
}

/** The same hover/focus lifetime for editable prose and published prose. */
export function useConnectionPreview(
  surface: MutableRefObject<HTMLElement | null>,
  resolve: (element: HTMLElement) => ConnectionPreviewDetails | null,
  revision: unknown,
) {
  const [mountedSurface, setMountedSurface] = useState<HTMLElement | null>(
    null,
  );
  const attach = useCallback(
    (element: HTMLElement | null) => {
      surface.current = element;
      setMountedSurface(element);
    },
    [surface],
  );
  const [active, setActive] = useState<{
    element: HTMLElement;
    details: ConnectionPreviewDetails;
  } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const suppressed = useRef<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const lookup = useStableHandler(resolve);
  const keep = useStableHandler(() => {
    clearTimeout(timer.current);
  });
  const close = useStableHandler(() => {
    keep();
    trigger.current = null;
    setActive(null);
  });
  const leave = useStableHandler(() => {
    keep();
    timer.current = setTimeout(() => {
      if (
        trigger.current?.contains(document.activeElement) ||
        panelRef.current?.contains(document.activeElement)
      )
        return;
      close();
    }, 140);
  });
  useEffect(() => {
    close();
    const root = mountedSurface ?? surface.current;
    if (!root) return;
    const inline = (target: EventTarget | null) =>
      target instanceof Element
        ? target.closest<HTMLElement>("a, [data-internal-reference-target]")
        : null;
    const enter = (event: Event) => {
      if (event instanceof PointerEvent && event.pointerType === "touch")
        return;
      const element = inline(event.target);
      if (!element || suppressed.current === element) return;
      if (
        event.type === "pointerover" &&
        (event as PointerEvent).relatedTarget instanceof Node &&
        element.contains((event as PointerEvent).relatedTarget as Node)
      )
        return;
      if (trigger.current === element && event.type !== "focusin") {
        if (panelRef.current) keep();
        return;
      }
      keep();
      const details = lookup(element);
      if (!details) {
        close();
        return;
      }
      details.onPrepare?.();
      const open = () => {
        if (
          element.isConnected &&
          (element.matches(":hover") ||
            element.contains(document.activeElement))
        ) {
          const currentDetails = lookup(element);
          if (!currentDetails) return;
          // A pending hover does not own the currently focused preview.
          trigger.current = element;
          setActive({ element, details: currentDetails });
        }
      };
      if (event.type === "focusin") open();
      else timer.current = setTimeout(open, 220);
    };
    const exit = (event: Event) => {
      const element = inline(event.target);
      const next = (event as FocusEvent).relatedTarget;
      if (
        next instanceof Node &&
        (element?.contains(next) || panelRef.current?.contains(next))
      )
        return;
      suppressed.current = null;
      leave();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        const previous = trigger.current;
        suppressed.current = previous;
        if (panelRef.current?.contains(document.activeElement))
          previous?.focus();
        close();
      } else if (
        event.key === "Tab" &&
        !event.shiftKey &&
        (trigger.current === document.activeElement ||
          (document.activeElement?.getAttribute("contenteditable") === "true" &&
            trigger.current &&
            document.activeElement.contains(trigger.current))) &&
        panelRef.current
      ) {
        const first = panelRef.current.querySelector<HTMLElement>("a,button");
        if (first) {
          event.preventDefault();
          event.stopPropagation();
          first.focus();
        }
      }
    };
    const outside = (event: Event) => {
      if (
        event.target instanceof Node &&
        !trigger.current?.contains(event.target) &&
        !panelRef.current?.contains(event.target)
      )
        close();
    };
    root.addEventListener("pointerover", enter);
    root.addEventListener("pointerout", exit);
    root.addEventListener("focusin", enter);
    root.addEventListener("focusout", exit);
    document.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", outside);
    return () => {
      keep();
      root.removeEventListener("pointerover", enter);
      root.removeEventListener("pointerout", exit);
      root.removeEventListener("focusin", enter);
      root.removeEventListener("focusout", exit);
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("pointerdown", outside);
    };
  }, [surface, mountedSurface, lookup, close, keep, leave]);
  useEffect(() => {
    // Saving or loading context refreshes the same connection; it does not
    // end the pointer/focus interaction. Resolve again without remounting it.
    const element = trigger.current;
    if (!element) return;
    const details = element.isConnected ? lookup(element) : null;
    if (details) setActive({ element, details });
    else close();
  }, [revision, lookup, close]);
  return { active, panelRef, close, keep, leave, attach };
}

function PreviewContent({ details }: { details: ConnectionPreviewDetails }) {
  const [url, setUrl] = useState(details.imageUrl ?? "");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    if (details.loadImage)
      void details
        .loadImage()
        .then((url) => {
          if (current) setUrl(url);
        })
        .catch(() => {
          if (current) setFailed(true);
        });
    return () => {
      current = false;
    };
  }, [details]);
  return (
    <IslandCardContent
      title={
        <>
          {details.sameIsland && (
            <span className="connection-preview-context">
              {LABELS.headingConnectionsThisNote}
            </span>
          )}
          {details.title}
        </>
      }
      image={{
        src: !failed ? url : undefined,
        onError: details.imageFailed,
      }}
      placeholder={<span className="font-writing-prose text-3xl opacity-40">⟂</span>}
    />
  );
}

export function ConnectionPreview({
  controller,
}: {
  controller: ReturnType<typeof useConnectionPreview>;
}) {
  const { active, panelRef, keep, leave, close } = controller;
  const id = useId();
  const [placement, setPlacement] = useState<
    ReturnType<typeof caretPopoverPlacement>
  >({ left: 12, top: 12 });
  useLayoutEffect(() => {
    if (!active) return;
    const place = () =>
      setPlacement(
        caretPopoverPlacement(
          active.element.getClientRects()[0] ??
            active.element.getBoundingClientRect(),
          panelRef.current?.offsetHeight || 240,
          browserViewportSize(),
          CONNECTION_PREVIEW_WIDTH,
          "above",
        ),
      );
    place();
    const stopObserving = observePopoverViewport(place);
    active.element.setAttribute("aria-controls", id);
    active.element.setAttribute("aria-expanded", "true");
    return () => {
      stopObserving();
      active.element.removeAttribute("aria-controls");
      active.element.removeAttribute("aria-expanded");
    };
  }, [active, panelRef, id]);
  if (!active) return null;
  const { details, element } = active;
  const content = (
    <PreviewContent
      key={`${details.title}:${details.imageKey ?? details.imageUrl ?? ""}`}
      details={details}
    />
  );
  const follow = () => {
    const image = panelRef.current?.querySelector("img");
    if (!details.retainForTransition) close();
    else keep();
    details.onNavigate(image);
  };
  return createPortal(
    <div
      id={id}
      role="dialog"
      aria-label="Connection preview"
      ref={panelRef}
      className="connection-preview-card fixed z-50 max-w-[calc(100vw-24px)] overflow-y-auto rounded-xl border border-nl-line bg-nl-panel text-nl-ink shadow-nl-float"
      data-editable={Boolean(details.onEdit || details.onRemove) || undefined}
      style={{ ...placement, width: CONNECTION_PREVIEW_WIDTH }}
      onPointerEnter={keep}
      onPointerLeave={leave}
      onFocus={keep}
      onBlur={leave}
    >
      {details.href ? (
        <a
          href={details.href}
          className="connection-preview-follow block overflow-hidden rounded-xl no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-nl-accent"
          onClick={(event) => {
            if (
              event.button ||
              event.metaKey ||
              event.ctrlKey ||
              event.altKey ||
              event.shiftKey
            )
              return;
            event.preventDefault();
            follow();
          }}
        >
          {content}
        </a>
      ) : (
        <button
          type="button"
          data-connection-follow=""
          className="connection-preview-follow block w-full overflow-hidden rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-nl-accent"
          onClick={follow}
        >
          {content}
        </button>
      )}
      {details.onEdit || details.onRemove ? (
        <div className="connection-preview-actions font-writing-ui text-xs">
          {details.onEdit ? (
            <button
              type="button"
              className="connection-preview-action"
              onClick={() => {
                close();
                details.onEdit?.();
              }}
            >
              Edit
            </button>
          ) : null}
          {details.onRemove ? (
            <button
              type="button"
              aria-label="Remove connection"
              className="connection-preview-action connection-preview-remove"
              onClick={() => {
                close();
                details.onRemove?.();
              }}
            >
              Remove
            </button>
          ) : null}
        </div>
      ) : null}
    </div>,
    element.closest(".writing-app") ?? document.body,
  );
}
