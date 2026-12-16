import type { PublishedImage } from "@writing-system/host/contracts";

export type WritingImageSource = {
  src: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
};

// Explicit sizes also let Chromium release detached lazy images; sizes="auto"
// can retain an entire removed article through its viewport listener.
export const WRITING_IMAGE_SIZES =
  "(max-width: 48rem) calc(100vw - 3rem), 45rem";

export function publishedImageSource(
  src: string,
  image?: PublishedImage,
  sizes = WRITING_IMAGE_SIZES,
): WritingImageSource {
  if (!image) return { src };
  const candidates = image.widths.map(
    (width) => `${src}/r1/${width}.webp ${width}w`,
  );
  // Small originals can fill the gap above their last downscaled rendition.
  if (
    candidates.length &&
    image.width < 1600 &&
    !image.widths.some((width) => width === image.width)
  )
    candidates.push(`${src} ${image.width}w`);
  return {
    src,
    width: image.width,
    height: image.height,
    ...(candidates.length ? { srcSet: candidates.join(", "), sizes } : {}),
  };
}
