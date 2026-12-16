import { createContext, useContext, useEffect, useState } from "react";
import type { DiagramImage } from "./diagram";

export const PublishedDiagrams = createContext<
  ReadonlyMap<string, DiagramImage> | undefined
>(undefined);

export function WritingDiagram({ source }: { source: string }) {
  const published = useContext(PublishedDiagrams)?.get(source);
  const [preview, setPreview] = useState<{
    source: string;
    image: DiagramImage;
  }>();
  useEffect(() => {
    if (published || !source.trim()) return;
    let current = true;
    const timeout = setTimeout(() => {
      void import("./diagram")
        .then(({ renderDiagram }) => renderDiagram(source))
        .catch((): DiagramImage => ({
          error: "The diagram renderer could not load.",
        }))
        .then((image) => {
          if (current) setPreview({ source, image });
        });
    }, 100);
    return () => {
      current = false;
      clearTimeout(timeout);
    };
  }, [source, published]);
  const image =
    published ?? (preview?.source === source ? preview.image : undefined);
  if (!image)
    return (
      <span className="writing-diagram-status" role="status">
        {source.trim()
          ? "Drawing diagram…"
          : "Enter Mermaid to draw a diagram."}
      </span>
    );
  if ("error" in image)
    return (
      <div className="writing-diagram-status" role="status">
        {image.error}
        <pre>{source}</pre>
      </div>
    );
  return (
    <div className="writing-diagram" data-diagram-type={image.type}>
      <img
        src={image.src}
        width={image.width}
        height={image.height}
        // Fit modest flowcharts to a narrow column. Larger ones can scroll
        // once their labels approach the size of a caption.
        style={
          image.type === "flowchart-v2"
            ? {
                maxWidth: `max(100%, ${Math.ceil(image.width * 0.74)}px)`,
                height: "auto",
              }
            : undefined
        }
        alt={image.alt}
      />
    </div>
  );
}
