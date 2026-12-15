import {
  lazy,
  Suspense,
  useEffect,
  useState,
  type ComponentProps,
} from "react";
import { useConnectionColumn } from "../features/writing/connections-panel";
import type { ConnectionGraph as Graph } from "../features/writing/editor/ConnectionGraph";
import { LABELS } from "../features/writing/user-facing-labels";

const ConnectionGraph = lazy(() =>
  import("../features/writing/editor/ConnectionGraph").then((module) => ({
    default: module.ConnectionGraph,
  })),
);
export const ReaderGraphOverlay = lazy(() =>
  import("../features/writing/editor/ConnectionGraph").then((module) => ({
    default: module.ConnectionGraphOverlay,
  })),
);

/** Load on first visibility; keep the camera alive when the panel folds again. */
export function ReaderGraph({
  folded,
  collapsed,
  ...props
}: ComponentProps<typeof Graph> & { folded: boolean; collapsed: boolean }) {
  const column = useConnectionColumn();
  const visible = column ? !collapsed : !folded;
  const [requested, setRequested] = useState(visible);
  useEffect(() => {
    if (visible) setRequested(true);
  }, [visible]);
  if (!visible && !requested) return null;
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-label={LABELS.connections}
          aria-busy="true"
          className="min-h-[200px] lg:min-h-[300px]"
        />
      }
    >
      <ConnectionGraph {...props} />
    </Suspense>
  );
}
