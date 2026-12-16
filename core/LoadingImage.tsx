import {
  useEffect,
  useContext,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ImgHTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";
import { LoadingStatus } from "@writing-system/host/LoadingStatus";
import { LABELS } from "@writing-system/host/user-facing-labels";
import { ImageHandoffContext, publicImageIdentity } from "@writing-system/host/image-handoff";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;
const LOAD_TIMEOUT_MS = 15_000;

type LoadingImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  pending?: boolean;
  recovery?: "retry-once";
  fill?: boolean;
  frameClassName?: string;
  frameStyle?: CSSProperties;
  frameRef?: Ref<HTMLSpanElement>;
  loadingLabel?: string;
  labelHidden?: boolean;
  announce?: boolean;
  fallback?: ReactNode;
  onFailure?(): void;
};

/** A new source owns a new image lifetime, including its event subscriptions. */
export function LoadingImage(props: LoadingImageProps) {
  return (
    <ImageRequest
      key={JSON.stringify([props.src, props.srcSet, props.recovery])}
      {...props}
    />
  );
}

function ImageRequest({
  pending = false,
  recovery,
  fill = false,
  frameClassName = "",
  frameStyle,
  frameRef,
  loadingLabel = LABELS.mediaLoadingImage,
  labelHidden = true,
  announce,
  fallback = LABELS.mediaImageUnavailable,
  onFailure,
  ...imageProps
}: LoadingImageProps) {
  const live = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const imageRef = useRef<HTMLImageElement>(null);
  const failure = useRef(onFailure);
  failure.current = onFailure;
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const src = imageProps.src;
  const handoff = useContext(ImageHandoffContext);
  const preview =
    src && publicImageIdentity(src) === handoff?.assetId ? handoff : undefined;
  const showPreview = preview && state !== "ready";

  useEffect(() => {
    const image = imageRef.current;
    if (!image || !src) return;
    let failed = false;
    const fail = () => {
      if (failed) return;
      failed = true;
      setState("failed");
      failure.current?.();
    };
    const loaded = () => {
      if (!failed) setState("ready");
    };
    image.addEventListener("load", loaded);
    if (!recovery) image.addEventListener("error", fail);
    if (image.complete) {
      if (image.naturalWidth > 0) loaded();
      else if (!recovery) fail();
    }
    const stopRecovery = recovery
      ? recoverImage(image, src, {
          onRetry: () => setState("loading"),
          onReady: loaded,
          onFailure: fail,
        })
      : undefined;
    return () => {
      image.removeEventListener("load", loaded);
      image.removeEventListener("error", fail);
      stopRecovery?.();
    };
  }, [src, recovery]);

  const current = src ? state : pending ? "loading" : "empty";
  const dimensions =
    Number(imageProps.width) > 0 && Number(imageProps.height) > 0;
  return (
    <span
      ref={frameRef}
      className={`pc-loading-image ${frameClassName}`}
      data-fill={fill || undefined}
      data-sized={dimensions || undefined}
      data-image-state={live ? (showPreview ? "ready" : current) : undefined}
      style={{
        ...(!fill && dimensions
          ? { aspectRatio: `${imageProps.width} / ${imageProps.height}` }
          : {}),
        ...frameStyle,
      }}
    >
      <span
        className="pc-image-content"
        aria-busy={(live && current === "loading") || undefined}
      >
        {src ? <img {...imageProps} ref={imageRef} /> : null}
        {showPreview ? (
          <img
            className="pc-image-handoff"
            data-image-handoff=""
            src={preview.src}
            alt=""
            aria-hidden="true"
          />
        ) : null}
      </span>
      {showPreview ? null : live && current === "loading" ? (
        <span className="pc-image-placeholder">
          <LoadingStatus
            size="image"
            labelHidden={labelHidden}
            announce={announce ?? Boolean(imageProps.alt)}
          >
            {loadingLabel}
          </LoadingStatus>
        </span>
      ) : current === "empty" || (live && current === "failed") ? (
        <span className="pc-image-placeholder">{fallback}</span>
      ) : null}
    </span>
  );
}

/** Optional recovery owns its timers and retry resources for one image lifetime. */
function recoverImage(
  image: HTMLImageElement,
  src: string,
  callbacks: { onRetry(): void; onReady(): void; onFailure(): void },
) {
  const controller = new AbortController();
  let disposed = false;
  let objectUrl: string | undefined;
  let timer: ReturnType<typeof setTimeout>;
  const withinDeadline = (work: Promise<void>) =>
    Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Image load timed out")),
          LOAD_TIMEOUT_MS,
        );
      }),
    ]).finally(() => clearTimeout(timer));

  const retry = async () => {
    // Reload the original URL without changing signed URLs or CDN cache keys.
    callbacks.onRetry();
    image.removeAttribute("srcset");
    image.removeAttribute("sizes");
    image.removeAttribute("src");
    const response = await fetch(src, {
      cache: "reload",
      credentials: "omit",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Image retry failed");
    const blob = await response.blob();
    if (disposed || controller.signal.aborted) return;
    objectUrl = URL.createObjectURL(blob);
    image.src = objectUrl;
    await image.decode();
  };

  const load = async () => {
    try {
      // Decode monitors the complete download; native load can remove the
      // loading status sooner, and progressive pixels stay visible throughout.
      await withinDeadline(image.decode());
    } catch {
      if (disposed) return;
      try {
        await withinDeadline(retry());
      } catch {
        if (!disposed) {
          controller.abort();
          callbacks.onFailure();
        }
        return;
      }
    }
    if (!disposed) callbacks.onReady();
  };
  void load();
  return () => {
    disposed = true;
    clearTimeout(timer);
    controller.abort();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
}
