import { useEffect, useState } from "react";

const arrivals = new Map<Element, () => void>();
let observer: IntersectionObserver | undefined;

/** One observer admits media near the viewport; leaving never unloads it. */
export function useMediaArrival<T extends Element>(eager = false) {
  const [element, ref] = useState<T | null>(null);
  const [arrived, setArrived] = useState(eager);
  useEffect(() => {
    if (arrived || eager || !element) return;
    if (typeof IntersectionObserver === "undefined") {
      setArrived(true);
      return;
    }
    observer ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) arrivals.get(entry.target)?.();
        }
      },
      { rootMargin: "300px 0px" },
    );
    arrivals.set(element, () => setArrived(true));
    observer.observe(element);
    return () => {
      observer?.unobserve(element);
      arrivals.delete(element);
      if (!arrivals.size) {
        observer?.disconnect();
        observer = undefined;
      }
    };
  }, [element, eager, arrived]);
  return { ref, arrived: eager || arrived };
}
