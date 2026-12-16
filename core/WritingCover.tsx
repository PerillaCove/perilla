import { LoadingImage } from "./LoadingImage";
import { LABELS } from "@writing-system/host/user-facing-labels";
import type { WritingImageSource } from "./published-images";

export function WritingCover({
  alt,
  caption,
  pending = false,
  ...imageSource
}: WritingImageSource & {
  alt: string;
  caption?: string;
  pending?: boolean;
}) {
  return (
    <figure className="writing-cover">
      <div className="writing-cover-frame">
        <LoadingImage
          {...imageSource}
          alt={alt}
          decoding="async"
          fill
          pending={pending}
          recovery="retry-once"
          announce
          fallback={<span role="status">{LABELS.mediaImageUnavailable}</span>}
          // React 18 passes the lowercase attribute through to the browser.
          {...{ fetchpriority: "high" }}
        />
      </div>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}
