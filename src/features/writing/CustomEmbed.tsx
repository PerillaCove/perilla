import type { ReactNode } from "react";
import type { EmbedElement } from "@writing-system/core/editor/writing-types";

export function CustomEmbed({
  node,
  renderer,
}: {
  node: EmbedElement;
  onExpand?: (node: EmbedElement) => void;
  renderer?: (node: EmbedElement) => ReactNode;
}) {
  if (!renderer) return null;
  return (
    <figure className="writing-embed" data-embed={node.component}>
      {renderer(node)}
      {node.caption && <figcaption>{node.caption}</figcaption>}
    </figure>
  );
}
