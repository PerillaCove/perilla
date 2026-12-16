/**
 * The picture inside a media card: the node's asset through its host resolver, the shared placeholder box while loading or on failure.
 * Reads assetId and alt off the element itself, like MediaFields, so the
 * prop-reading guards live here once.
 */

import type { TElement } from "platejs";
import { useMediaArrival } from "../../use-media-arrival";
import { useAssetUrl } from "../use-asset-url";
import { LoadingImage } from "../../LoadingImage";
import { LABELS } from "@writing-system/host/user-facing-labels";
import { publishedImageSource } from "../../published-images";

export const AssetImage = ({
  element,
  className,
  loadingLabel,
  fill = false,
}: {
  element: TElement;
  className: string;
  loadingLabel: string;
  fill?: boolean;
}) => {
  const assetId = typeof element.assetId === "string" ? element.assetId : "";
  const alt =
    (typeof element.alt === "string" && element.alt) ||
    (typeof element.caption === "string" ? element.caption : "");
  const eager = element.type === "cover";
  const { ref, arrived } = useMediaArrival<HTMLSpanElement>(eager);
  const { url, image, error, invalidate } = useAssetUrl(
    assetId,
    undefined,
    arrived,
  );
  return (
    <LoadingImage
      frameRef={ref}
      fill={fill}
      frameStyle={
        element.type === "cover" ? { aspectRatio: "16 / 9" } : undefined
      }
      pending={Boolean(assetId) && !url && !error}
      fallback={error || LABELS.mediaImageUnavailable}
      loadingLabel={loadingLabel}
      alt={alt}
      className={className}
      {...publishedImageSource(url, image)}
      loading={eager ? "eager" : "lazy"}
      onError={invalidate}
      decoding="async"
    />
  );
};
