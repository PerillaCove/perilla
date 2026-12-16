import { useEffect, type RefObject } from "react";
import { cancelScrollAnimation } from "../scroll-to-element";
import {
  revealWritingPosition,
  type WritingArrival,
  type WritingDestination,
} from "../writing-position";

export function useEditorArrival(
  arrival: WritingArrival | undefined,
  containerRef: RefObject<HTMLElement | null>,
  reveal: (destination: WritingDestination) => boolean,
  cancel: () => void,
) {
  useEffect(() => {
    if (!arrival) return;
    revealWritingPosition(arrival.position, {
      reveal,
      scroll: (top) => {
        const container = containerRef.current;
        if (!container) return;
        cancelScrollAnimation(container);
        container.scrollTop = top;
      },
    });
    return cancel;
  }, [arrival, containerRef, reveal, cancel]);
}
