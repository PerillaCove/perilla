import type { PlateElementProps } from "platejs/react";
import { getEmbedDefinition } from "@writing-system/core/embed-registry";
import {
  MediaCaption,
  MediaFields,
  MediaFigure,
} from "./components/MediaFigure";
import { useNodeEdits } from "@writing-system/core/editor/use-node-edits";
/**
 * Embeds are void in the editor: the document carries only a registry key
 * and validated props, so the editor shows what will publish plus the
 * caption field, and never lets markup into the document.
 */
export const EmbedElement = (props: PlateElementProps) => {
  const { remove } = useNodeEdits(props.element);
  const component = String(props.element.component ?? "");
  const definition = getEmbedDefinition(component);
  const embedProps = (props.element.props ?? {}) as Record<string, unknown>;

  return (
    <MediaFigure
      attributes={props.attributes}
      className="my-8"
      caption={<MediaCaption element={props.element} />}
      details={<MediaFields element={props.element} />}
      onRemove={remove}
      plateChildren={props.children}
    >
      <div className="rounded-lg border border-nl-line p-4 text-[13px] text-nl-ink-3">
        {definition ? (
          <>
            <span className="font-medium text-nl-ink-2">
              {definition.label}
            </span>
            <span className="ml-2">
              {definition.requiredStringProps
                .map((name) => `${name}: ${String(embedProps[name] ?? "")}`)
                .join("  ")}
            </span>
          </>
        ) : (
          `Unknown embed: ${component}`
        )}
      </div>
    </MediaFigure>
  );
};
