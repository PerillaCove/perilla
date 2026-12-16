import { useState, type ImgHTMLAttributes, type ReactNode } from "react";
import { LoadingImage } from "./LoadingImage";
import { LABELS } from "@writing-system/host/user-facing-labels";
import "@writing-system/host/island-card.css";

/** Shared card contents; the surrounding surface owns navigation and controls. */
export function IslandCardContent({
  title,
  image,
  className = "",
  placeholder,
  gated = false,
  overlay,
}: {
  title: ReactNode;
  image: Pick<
    ImgHTMLAttributes<HTMLImageElement>,
    | "src"
    | "srcSet"
    | "sizes"
    | "width"
    | "height"
    | "fetchPriority"
    | "style"
    | "loading"
    | "onError"
  >;
  className?: string;
  placeholder?: ReactNode;
  gated?: boolean;
  overlay?: ReactNode;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const hasImage = Boolean(image.src && image.src !== failedSrc);
  const { fetchPriority, ...imageProps } = image;
  return (
    <span
      className={`island-card-content ${className}`}
      data-has-image={hasImage || undefined}
    >
      <span className="island-card-image" aria-hidden="true">
        {hasImage ? (
          <LoadingImage
            fill
            onFailure={() => setFailedSrc(image.src)}
            {...imageProps}
            {...(fetchPriority ? { fetchpriority: fetchPriority } : {})}
            alt=""
            decoding="async"
            onError={(event) => {
              setFailedSrc(image.src);
              image.onError?.(event);
            }}
          />
        ) : (
          placeholder
        )}
      </span>
      {gated ? (
        <span
          className="island-card-gate"
          role="img"
          aria-label={LABELS.gated.title}
          title={LABELS.gated.title}
        >
          <i className="fa-solid fa-lock" aria-hidden="true" />
        </span>
      ) : null}
      <span className="island-card-title">{title}</span>
      {overlay}
    </span>
  );
}
