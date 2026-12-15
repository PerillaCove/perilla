import { useCallback, useRef } from "react";

/**
 * A handler with a stable identity that always calls the latest closure.
 * This is what a memoized child needs from a callback prop: passing it never
 * re-renders the child, while the body still sees current state. The ref is
 * written during render, which is safe because the stored function is only
 * ever read back inside event handlers, never during a render.
 */
export const useStableHandler = <Args extends unknown[], Result>(
  handler: (...args: Args) => Result,
): ((...args: Args) => Result) => {
  const ref = useRef(handler);
  ref.current = handler;
  return useCallback((...args: Args) => ref.current(...args), []);
};
