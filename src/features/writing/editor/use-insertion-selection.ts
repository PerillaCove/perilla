import { useEffect, useRef } from "react";
import type { RangeRef, SlateEditor } from "platejs";

/** Keep a toolbar gesture anchored while its buttons or menus take focus. */
export const useInsertionSelection = (editor: SlateEditor) => {
  const retained = useRef<RangeRef | null>(null);
  const release = () => {
    const range = retained.current?.unref();
    retained.current = null;
    return range;
  };
  useEffect(
    () => () => {
      retained.current?.unref();
    },
    [editor],
  );
  return {
    capture() {
      release();
      retained.current = editor.selection
        ? editor.api.rangeRef(editor.selection, { affinity: "forward" })
        : null;
    },
    restore() {
      const range = release();
      if (range) editor.tf.select(range);
    },
  };
};
