import { WritingDiagram } from "./WritingDiagram";
import { ExcerptContinuation } from "./ExcerptContinuation";
import {
  excerptSection,
  type ExcerptSource,
  type LoadExcerpt,
} from "./section-excerpt";
import "./section-excerpt.css";
/**
 * THE public article — the single React component that defines what a
 * published writing looks like. Rendered two ways from the same code:
 *
 *   - At publish time: react-dom/server renderToStaticMarkup produces the
 *     static HTML for /writing/<slug>/.
 *   - In the browser: the reader renders it live with interactive on, which
 *     enables smooth-scroll internal references.
 *
 * "Public mode" of a writing is this component; change it here and both the
 * published HTML (on republish) and the reader change together. Typography
 * comes from the shared writing.css.
 */

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
  type MouseEventHandler,
} from "react";
import type {
  PublishedImages,
  WritingIdentity,
  PublishedWritingDirectoryEntry,
} from "@perilla/host/contracts";
import { publishedImageSource } from "./published-images";
import { useMediaArrival } from "./use-media-arrival";
import { useAssetUrl } from "./editor/use-asset-url";
import type { AssetResolver } from "./editor/editor-services";
import { GlassArrowButton } from "./GlassArrowButton";
import { LoadingImage } from "./LoadingImage";
import { CustomEmbed } from "@perilla/host/CustomEmbed";
import type {
  CodeBlockElement,
  CoverElement,
  EditorElement,
  EditorInline,
  EditorText,
  EmbedElement,
  EquationElement,
  HeadingElement,
  ImageElement,
  ImageGalleryElement,
  InlineEquationElement,
  ListElement,
  WritingValue,
} from "./editor/writing-types";
import {
  authoredConnectionTargetsOf,
  connectionOriginAnchor,
  isConnectionOriginAnchor,
  isEditorText,
} from "./editor/writing-document";
import {
  anchorsByBlockId,
  computeHeadingAnchors,
  computeHeadingPreviewAnchors,
  outgoingReferenceHref,
  outgoingReferenceIndex,
  type OutgoingReferenceIndex,
  publicAssetPath,
  titleAnchorId,
  type ResolvedOutgoingReference,
} from "./article-model";
import {
  embedAspectRatio,
  embedMaxWidth,
  getEmbedDefinition,
} from "./embed-registry";
import {
  headingShareUrl,
  isSiteUrl,
  writingUrl,
  writingPageFromUrl,
} from "@perilla/host/writing-page-url";
import { LABELS } from "@perilla/host/user-facing-labels";
import { scrollToElement } from "./scroll-to-element";
import { typesetTexToHtml } from "./equation-typesetting";
import { HeadingLinkButton } from "./HeadingLinkButton";
import { WritingCover } from "./WritingCover";
import { IslandCardContent } from "./IslandCardContent";
import { previewImageAssetId } from "./preview-image";
import { WritingTitle } from "./WritingTitle";
import { audioAnchors, TITLE_AUDIO } from "./audio-presentation";
import {
  AudioAttachmentProvider,
  AudioAttachmentSlot,
} from "./AudioAttachment";
import { AudioPlayer, type AudioPlayerProps } from "./AudioPlayer";

/**
 * A live surface's upgrade for one embed kind, keyed by registry entry. The
 * publish-time render passes none and gets the static fallbacks; the reader
 * passes renderers that mount the real interactive components (lazily, so a
 * page only downloads the embeds it contains). Keeping the heavy components
 * out of this file keeps them out of the SSR artifact.
 */
export type EmbedRenderers = Partial<
  Record<string, (node: EmbedElement) => ReactNode>
>;

/** What a surface uses to turn an asset id into a fetchable URL. Published
 *  pages use the public path; private views such as Trash use signed URLs. */
export type AssetUrlResolver = (assetId: string) => string | undefined;

const ArticleAssets = createContext<AssetResolver | undefined>(undefined);
const QuotedSource = createContext<
  (ExcerptSource & { openingLength: number }) | null
>(null);

function useArticleAsset(
  id: string,
  assetUrl: AssetUrlResolver,
  enabled: boolean,
  images?: PublishedImages,
) {
  const resolve = useContext(ArticleAssets);
  const download = useAssetUrl(id, resolve, enabled && Boolean(resolve));
  const src = !id ? "" : resolve ? download.url : assetUrl(id);
  return {
    ...publishedImageSource(src ?? "", resolve ? download.image : images?.[id]),
    pending: resolve
      ? Boolean(id) && !download.url && !download.error
      : src === undefined,
    onError: download.invalidate,
  };
}

function ArticleCover({
  node,
  assetUrl,
  images,
}: {
  node: CoverElement;
  assetUrl: AssetUrlResolver;
  images?: PublishedImages;
}) {
  const source = useArticleAsset(node.assetId, assetUrl, true, images);
  return <WritingCover {...source} alt={node.alt} caption={node.caption} />;
}

function ArticleVideo({
  node,
  assetUrl,
  style,
}: {
  node: EmbedElement;
  assetUrl: AssetUrlResolver;
  style: CSSProperties;
}) {
  const { ref, arrived } = useMediaArrival<HTMLVideoElement>();
  const video = useArticleAsset(String(node.props.assetId), assetUrl, arrived);
  const poster = useArticleAsset(
    typeof node.props.posterAssetId === "string"
      ? node.props.posterAssetId
      : "",
    assetUrl,
    arrived,
  );
  return (
    <video
      ref={ref}
      controls
      playsInline
      preload="none"
      src={video.src || undefined}
      poster={arrived && poster.src ? poster.src : undefined}
      style={style}
      onError={video.onError}
    />
  );
}

/**
 * Typesetting is memoized per expression: a live surface re-renders the
 * article on unrelated state (theme, sidebar, selection), and a math-heavy
 * writing must pay KaTeX once per equation, not once per render. The KaTeX
 * doing the work arrives through equation-typesetting.ts — this component
 * never imports it, which is what keeps mathless pages from downloading it.
 */
const EquationBlock = ({ node }: { node: EquationElement }) => {
  const html = useMemo(
    () => typesetTexToHtml(node.texExpression, true),
    [node.texExpression],
  );
  const expansion =
    typeof node.expansion === "string" && node.expansion.trim()
      ? node.expansion
      : null;
  const workingHtml = useMemo(
    () => (expansion ? typesetTexToHtml(expansion, true) : ""),
    [expansion],
  );
  const equation = (
    <div
      className="writing-equation"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
  if (!expansion) return equation;
  // The working is content, so it is baked like the equation: a native
  // <details> keeps the derivation in the static page — readable without
  // JavaScript, visible to crawlers — while the page still leads with the
  // concise equation. Every surface renders this same markup.
  return (
    <div className="writing-equation-group">
      {equation}
      <details>
        <summary
          aria-label={LABELS.workingToggleAria}
          className="writing-equation-working-toggle"
          title={LABELS.workingToggleAria}
        >
          <span aria-hidden="true" className="writing-derivation-mark" />
        </summary>
        <div
          className="writing-equation-working"
          dangerouslySetInnerHTML={{ __html: workingHtml }}
        />
      </details>
    </div>
  );
};

const InlineEquation = ({ node }: { node: InlineEquationElement }) => {
  const html = useMemo(
    () => typesetTexToHtml(node.texExpression, false),
    [node.texExpression],
  );
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
};

const renderText = (node: EditorText, key: number): ReactNode => {
  let content: ReactNode = node.text;
  if (node.code) content = <code>{content}</code>;
  if (node.strikethrough) content = <s>{content}</s>;
  if (node.bold) content = <strong>{content}</strong>;
  if (node.italic) content = <em>{content}</em>;
  if (node.subscript) content = <sub>{content}</sub>;
  if (node.superscript) content = <sup>{content}</sup>;
  return <span key={key}>{content}</span>;
};

const InlineNodes = ({
  nodes,
  anchors,
  sourceId,
  crossReferences,
  interactive,
  path,
}: {
  nodes: EditorInline[];
  anchors: Map<string, string>;
  sourceId?: string;
  crossReferences: OutgoingReferenceIndex;
  interactive: boolean;
  /**
   * The containing block's document path. Each connection-bearing inline is
   * stamped with its own full path — the same path extraction reports as
   * referencePath, since both read the same normalized value — so the live
   * reader can travel from a connection to the inline it derives from.
   */
  path: number[];
}) => {
  const quote = useContext(QuotedSource);
  return (
    <>
      {nodes.map((node, index) => {
        if (isEditorText(node)) return renderText(node, index);
        if (node.type === "break") return <br key={index} />;
        if (node.type === "inline_equation") {
          return <InlineEquation key={index} node={node} />;
        }
        const connectionPath = [...path, index];
        const connectionPathValue = connectionPath.join(".");
        const originAnchor = isConnectionOriginAnchor(node.publicAnchor)
          ? node.publicAnchor
          : connectionOriginAnchor(connectionPath);
        if (node.type === "external_link") {
          if (quote && !quote.slug)
            return <span key={index}>{node.children.map(renderText)}</span>;
          // A link to one of our own pages — anyone's, by URL alone — is marked
          // so the reading stylesheet can dress it as the connection it is.
          const page = writingPageFromUrl(node.url);
          const offSite = !isSiteUrl(node.url);
          return (
            <a
              href={node.url}
              key={index}
              {...(page && !quote
                ? {
                    "data-writing-link": page.slug,
                    "data-connection-path": connectionPathValue,
                    id: originAnchor ?? undefined,
                  }
                : {})}
              target={offSite ? "_blank" : undefined}
              rel={offSite ? "noopener noreferrer" : "noopener"}
            >
              {node.children.map(renderText)}
            </a>
          );
        }
        if (node.type === "internal_reference") {
          const connection = authoredConnectionTargetsOf(node)[0];
          if (!connection)
            return <span key={index}>{node.children.map(renderText)}</span>;
          const anchor =
            connection.targetNoteId === sourceId && connection.targetBlockId
              ? anchors.get(connection.targetBlockId)
              : undefined;
          // A quoted link belongs to the source. Its path and fragment must
          // never identify a passage or graph edge in the surrounding island.
          if (quote) {
            const cross = crossReferences.resolve(connection);
            const href =
              anchor && quote.slug
                ? `/writing/${quote.slug}/#${anchor}`
                : cross
                  ? outgoingReferenceHref(cross)
                  : undefined;
            return href ? (
              <a href={href} key={index}>
                {node.children.map(renderText)}
              </a>
            ) : (
              <span key={index}>{node.children.map(renderText)}</span>
            );
          }
          if (anchor) {
            return (
              <a
                data-connection-path={connectionPathValue}
                data-reference-id={connection.referenceId}
                data-internal-reference=""
                href={`#${anchor}`}
                id={originAnchor ?? undefined}
                key={index}
                onClick={
                  interactive
                    ? (event) => {
                        if (
                          event.defaultPrevented ||
                          event.button !== 0 ||
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey
                        )
                          return;
                        // Within this article, never getElementById: on a
                        // published page the hidden static copy holds the
                        // same ids and would swallow the scroll.
                        event.preventDefault();
                        const target = event.currentTarget
                          .closest("article")
                          ?.querySelector(`#${CSS.escape(anchor)}`);
                        if (target) scrollToElement(target);
                      }
                    : undefined
                }
              >
                {node.children.map(renderText)}
              </a>
            );
          }
          // A reference into another writing: linked when that writing is
          // published (resolved at publish into crossReferences); otherwise
          // the words stand alone — a private target never gets a dead link.
          const cross = crossReferences.resolve(connection);
          if (cross) {
            return (
              <a
                data-connection-path={connectionPathValue}
                data-cross-reference={cross.slug}
                data-gated={cross.access === "locked" || undefined}
                data-reference-id={connection.referenceId}
                data-internal-reference=""
                href={outgoingReferenceHref(cross)}
                id={originAnchor ?? undefined}
                key={index}
                title={
                  cross.headingText
                    ? `${cross.noteTitle} — ${cross.headingText}`
                    : cross.noteTitle
                }
              >
                {cross.access === "locked" ? (
                  <i
                    className="fa-solid fa-lock"
                    aria-label={LABELS.gated.title}
                    style={{ fontSize: "0.65em", marginRight: "0.4em" }}
                  />
                ) : null}
                {node.children.map(renderText)}
              </a>
            );
          }
          return <span key={index}>{node.children.map(renderText)}</span>;
        }
        return null;
      })}
    </>
  );
};

const HeadingBlock = ({
  node,
  audioTrigger,
  anchors,
  sourceId,
  crossReferences,
  interactive,
  path,
  slug,
  onOpenConnections,
}: {
  node: HeadingElement;
  audioTrigger?: ReactNode;
  anchors: Map<string, string>;
  sourceId?: string;
  crossReferences: OutgoingReferenceIndex;
  interactive: boolean;
  path: number[];
  slug?: string;
  onOpenConnections?: (blockId: string | null, anchor: HTMLElement) => void;
}) => {
  const Tag = node.type;
  const anchor = anchors.get(node.blockId);
  const headingLink =
    slug && anchor ? headingShareUrl(writingUrl(slug), anchor) : null;
  // The blockId rides along so the reader can mark connected headings with
  // their count — the same marker the editor shows (writing.css). The
  // marker button exists only where a surface can open it (the live
  // reader); static pages have no connection-list controls.
  return (
    <Tag
      className={headingLink ? "writing-heading" : undefined}
      data-heading-block-id={node.blockId}
      {...(anchor ? { id: anchor } : {})}
    >
      <InlineNodes
        anchors={anchors}
        sourceId={sourceId}
        crossReferences={crossReferences}
        interactive={interactive}
        nodes={node.children}
        path={path}
      />
      {audioTrigger}
      {onOpenConnections && node.blockId ? (
        <span className="writing-connection-slot">
          <button
            aria-label={LABELS.headingConnectionsAria}
            className="writing-connection-marker"
            onClick={(event) =>
              onOpenConnections(node.blockId, event.currentTarget)
            }
            type="button"
          />
        </span>
      ) : null}
      {headingLink ? (
        <span className="writing-heading-copy-action">
          <HeadingLinkButton href={headingLink} />
        </span>
      ) : null}
    </Tag>
  );
};

/** Draft URLs can still be resolving; public URLs are immediately available. */
const ArticleImage = ({
  assetId,
  assetUrl,
  images,
  alt,
}: {
  assetId: string;
  assetUrl: AssetUrlResolver;
  images?: PublishedImages;
  alt: string;
}) => {
  const { ref, arrived } = useMediaArrival<HTMLSpanElement>();
  const source = useArticleAsset(assetId, assetUrl, arrived, images);
  return (
    <LoadingImage
      frameRef={ref}
      alt={alt}
      loading="lazy"
      decoding="async"
      {...source}
    />
  );
};

const ImageBlock = ({
  node,
  assetUrl,
  images,
}: {
  node: ImageElement;
  assetUrl: AssetUrlResolver;
  images?: PublishedImages;
}) => (
  <figure
    className="writing-figure"
    style={node.width ? { width: node.width } : undefined}
  >
    <ArticleImage
      alt={node.alt}
      assetId={node.assetId}
      assetUrl={assetUrl}
      images={images}
    />
    {node.caption ? <figcaption>{node.caption}</figcaption> : null}
  </figure>
);

/** Carousel intent belongs to authoring; one item reads as one plain figure. */
const singleImageFromGallery = (
  node: ImageGalleryElement,
): ImageElement | null => {
  const [item] = node.items;
  if (!item || node.items.length !== 1) return null;
  return { type: "image", ...item, children: [{ text: "" }] };
};

const ImageGalleryBlock = ({
  node,
  assetUrl,
  interactive,
  images,
}: {
  node: ImageGalleryElement;
  assetUrl: AssetUrlResolver;
  interactive: boolean;
  images?: PublishedImages;
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef(0);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(
    () => () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  const measureActiveSlide = () => {
    const track = trackRef.current;
    if (!track) return;
    const center = track.scrollLeft + track.clientWidth / 2;
    let closest = 0;
    let distance = Number.POSITIVE_INFINITY;
    Array.from(track.children).forEach((child, index) => {
      if (!(child instanceof HTMLElement)) return;
      const childCenter = child.offsetLeft + child.offsetWidth / 2;
      const nextDistance = Math.abs(childCenter - center);
      if (nextDistance < distance) {
        closest = index;
        distance = nextDistance;
      }
    });
    setActiveIndex(closest);
  };

  const onScroll = () => {
    if (!interactive) return;
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(measureActiveSlide);
  };

  const travel = (index: number) => {
    const track = trackRef.current;
    const slide = track?.children.item(index);
    if (!track || !(slide instanceof HTMLElement)) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    track.scrollTo({
      left: slide.offsetLeft - (track.clientWidth - slide.clientWidth) / 2,
      behavior: reduced ? "auto" : "smooth",
    });
    setActiveIndex(index);
  };

  return (
    <div
      aria-label={LABELS.imageCarousel}
      className="writing-carousel"
      role="region"
    >
      <div className="writing-carousel-viewport">
        <div
          aria-label={LABELS.carouselImages}
          className="writing-carousel-track"
          onScroll={onScroll}
          ref={trackRef}
          tabIndex={0}
        >
          {node.items.map((item, index) => (
            <figure
              aria-label={`${index + 1} of ${node.items.length}`}
              className="writing-carousel-slide"
              key={`${item.assetId}:${index}`}
            >
              <ArticleImage
                alt={item.alt}
                assetId={item.assetId}
                assetUrl={assetUrl}
                images={images}
              />
              {item.caption ? <figcaption>{item.caption}</figcaption> : null}
            </figure>
          ))}
        </div>
        {interactive ? (
          <>
            <GlassArrowButton
              direction="previous"
              aria-label={LABELS.previousImage}
              className="writing-carousel-button writing-carousel-button-previous"
              disabled={activeIndex === 0}
              onClick={() => travel(Math.max(0, activeIndex - 1))}
              type="button"
            />
            <GlassArrowButton
              direction="next"
              aria-label={LABELS.nextImage}
              className="writing-carousel-button writing-carousel-button-next"
              disabled={activeIndex === node.items.length - 1}
              onClick={() =>
                travel(Math.min(node.items.length - 1, activeIndex + 1))
              }
              type="button"
            />
            <span
              aria-live="polite"
              className="writing-carousel-count"
            >{`${activeIndex + 1} / ${node.items.length}`}</span>
          </>
        ) : null}
      </div>
    </div>
  );
};

const ListBlock = ({
  node,
  anchors,
  sourceId,
  crossReferences,
  interactive,
  path,
}: {
  node: ListElement;
  anchors: Map<string, string>;
  sourceId?: string;
  crossReferences: OutgoingReferenceIndex;
  interactive: boolean;
  path: number[];
}) => {
  const Tag = node.type;
  return (
    <Tag>
      {node.children.map((item, index) => (
        <li key={index}>
          {item.children.map((child, childIndex) =>
            child.type === "lic" ? (
              <InlineNodes
                anchors={anchors}
                sourceId={sourceId}
                crossReferences={crossReferences}
                interactive={interactive}
                key={childIndex}
                nodes={child.children}
                path={[...path, index, childIndex]}
              />
            ) : (
              <ListBlock
                anchors={anchors}
                sourceId={sourceId}
                crossReferences={crossReferences}
                interactive={interactive}
                key={childIndex}
                node={child}
                path={[...path, index, childIndex]}
              />
            ),
          )}
        </li>
      ))}
    </Tag>
  );
};

const CodeBlock = ({ node }: { node: CodeBlockElement }) => (
  <pre className="writing-code">
    <code>{node.children.map((child) => child.text).join("")}</code>
  </pre>
);

/**
 * Embeds render natively — a lazy iframe or a native <video> — so they work
 * with no JavaScript at all. The data-embed marker names the registry entry
 * for any later client-side enhancement.
 */
const EmbedBlock = ({
  node,
  renderers,
  onExpandEmbed,
  assetUrl,
}: {
  node: EmbedElement;
  renderers?: EmbedRenderers;
  onExpandEmbed?: (node: EmbedElement) => void;
  assetUrl: AssetUrlResolver;
}) => {
  const definition = getEmbedDefinition(node.component);
  if (!definition) return null;
  if (node.component !== "video" && node.component !== "youtube")
    return (
      <CustomEmbed
        node={node}
        onExpand={onExpandEmbed}
        renderer={renderers?.[node.component]}
      />
    );
  const { props } = node;
  const title =
    typeof props.title === "string" ? props.title : "Embedded media";
  const style = {
    aspectRatio: embedAspectRatio(props),
    maxWidth: embedMaxWidth(props),
  };

  let media: ReactNode = null;
  if (node.component === "youtube") {
    media = (
      <iframe
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        src={`https://www.youtube-nocookie.com/embed/${String(props.videoId)}`}
        style={style}
        title={title}
      />
    );
  } else if (node.component === "video") {
    media = <ArticleVideo node={node} assetUrl={assetUrl} style={style} />;
  }
  if (!media) return null;

  return (
    <figure className="writing-embed" data-embed={node.component}>
      {media}
      {node.caption ? <figcaption>{node.caption}</figcaption> : null}
    </figure>
  );
};

export function SectionExcerpt({
  sourceId,
  blockId,
  heading,
  credit,
  actions,
  load,
  writings,
  resolveAsset,
  resolveAudio,
}: {
  sourceId: string;
  blockId: string;
  heading: string;
  credit: ReactNode;
  actions?: ReactNode;
  load?: LoadExcerpt;
  writings?: PublishedWritingDirectoryEntry[];
  resolveAsset?: AssetResolver;
  resolveAudio?: AudioPlayerProps["resolveSource"];
}) {
  const { ref, arrived } = useMediaArrival<HTMLQuoteElement>();
  const [source, setSource] = useState<ExcerptSource | null>();
  useEffect(() => {
    if (!load || !arrived) return;
    const controller = new AbortController();
    const { signal } = controller;
    void load(sourceId, signal)
      .catch(() => null)
      .then((result) => {
        if (!signal.aborted) setSource(result);
      });
    return () => controller.abort();
  }, [arrived, load, sourceId]);
  const section = useMemo(
    () => source && excerptSection(source.value, blockId),
    [source, blockId],
  );
  const fold =
    section && section.body.length > Math.max(2, section.openingLength);
  const value = useMemo(
    () => section && [section.heading, ...section.body],
    [section],
  );
  return (
    <blockquote className="writing-excerpt" ref={ref}>
      <div className="writing-excerpt-header">
        <div className="writing-excerpt-credit">From {credit}</div>
        {actions}
      </div>
      {source && value && section?.body.length ? (
        <QuotedSource.Provider
          value={{
            ...source,
            openingLength: fold ? section.openingLength : section.body.length,
          }}
        >
          <WritingArticle
            {...source}
            writings={writings}
            value={value}
            interactive
            resolveAsset={resolveAsset}
            resolveAudio={resolveAudio}
          />
        </QuotedSource.Provider>
      ) : (
        <>
          <div className="writing-excerpt-title">{heading}</div>
          {load && source !== undefined && (
            <div className="writing-excerpt-status" role="status">
              {section ? "This section is empty." : "Excerpt unavailable."}
            </div>
          )}
        </>
      )}
    </blockquote>
  );
}

export const WritingArticle = ({
  loadExcerpt,
  writings,
  title,
  value,
  crossReferences,
  interactive = false,
  embedRenderers,
  onExpandEmbed,
  assetUrl = publicAssetPath,
  resolveAsset,
  resolveAudio,
  images,
  onOpenConnections,
  onNavigate,
  slug,
  source,
}: {
  /**
   * The writing's title, rendered as the page's `<h1>`.
   */
  title: string;
  value: WritingValue;
  loadExcerpt?: LoadExcerpt;
  writings?: PublishedWritingDirectoryEntry[];
  /** Publish-time resolutions for references into other writings. */
  crossReferences?: ResolvedOutgoingReference[];
  /** Browser mode: enables smooth-scroll internal references. */
  interactive?: boolean;
  /** Live upgrades per embed kind; omitted, embeds show static fallbacks. */
  embedRenderers?: EmbedRenderers;
  /** Live expand-in-place for an embed; omitted, the link navigates. */
  onExpandEmbed?: (node: EmbedElement) => void;
  /** Asset id → URL. Published pages keep the default public path; the
   *  private views supply authenticated or signed asset URLs. */
  assetUrl?: AssetUrlResolver;
  resolveAsset?: AssetResolver;
  resolveAudio?: AudioPlayerProps["resolveSource"];
  images?: PublishedImages;
  /** Passed only by the live reader: gives the title and connected headings
   *  marker buttons that open their connection lists. */
  onOpenConnections?: (blockId: string | null, anchor: HTMLElement) => void;
  onNavigate?: MouseEventHandler<HTMLElement>;
  /** Document identity, also used when viewing a private writing in Trash. */
  source?: WritingIdentity;
  /** The published identity that makes each body heading copyable. */
  slug?: string;
}) => {
  const quote = useContext(QuotedSource);
  const fullValue = quote?.value ?? value;
  const anchors = useMemo(
    () => anchorsByBlockId(computeHeadingAnchors(fullValue, title)),
    [fullValue, title],
  );
  const localCardTargets = useMemo(() => {
    const self = source?.id ?? slug;
    if (
      !value.some(
        (node) =>
          node.type === "connection_card" &&
          node.connections[0].targetNoteId === self,
      )
    )
      return;
    const fallback = previewImageAssetId(fullValue);
    return new Map(
      computeHeadingPreviewAnchors(fullValue, title).map((heading) => [
        heading.blockId,
        {
          heading,
          image: heading.previewImageAssetId ?? fallback,
        },
      ]),
    );
  }, [value, fullValue, title, source?.id, slug]);
  const referenceIndex = useMemo(
    () =>
      outgoingReferenceIndex(
        crossReferences,
        writings,
        source?.kind === "private" ? "private" : "public",
      ),
    [crossReferences, writings, source?.kind],
  );
  // The cover is the lead image: it sits above the title, so it renders
  // before the h1 while every other block renders after it. Normalization
  // guarantees at most one, first (writing-document.ts → hoistCover).
  const hasLeadCover = value[0]?.type === "cover";
  const body = hasLeadCover ? value.slice(1) : value;
  const audioIndex = useMemo(
    () => (quote ? new Map() : audioAnchors(value, Boolean(title.trim()))),
    [value, title, quote],
  );
  const titleAnchor = titleAnchorId(title);

  const renderBlock = (
    node: EditorElement,
    index: number,
    documentIndex: number,
  ) => {
    {
      switch (node.type) {
        case "connection_card": {
          const target = node.connections[0];
          const local =
            target.targetNoteId === (source?.id ?? slug) && target.targetBlockId
              ? localCardTargets?.get(target.targetBlockId)
              : undefined;
          const cross = referenceIndex.resolve(target);
          if (quote) {
            // Quoting never follows a second excerpt, even in a cycle.
            if (cross)
              return (
                <a key={index} href={outgoingReferenceHref(cross)}>
                  {cross.headingText ?? cross.noteTitle}
                </a>
              );
            if (local)
              return (
                <a
                  key={index}
                  href={`/writing/${slug}/#${local.heading.anchor}`}
                >
                  {local.heading.text}
                </a>
              );
            return null;
          }
          if (!local && !cross) return null;
          if (
            node.presentation === "excerpt" &&
            cross?.access === "readable" &&
            cross.blockId
          ) {
            return (
              <SectionExcerpt
                key={JSON.stringify([
                  target.referenceId,
                  cross.slug,
                  cross.blockId,
                ])}
                sourceId={cross.slug}
                blockId={cross.blockId}
                heading={cross.headingText ?? ""}
                load={interactive ? loadExcerpt : undefined}
                writings={writings}
                credit={
                  <a
                    data-connection-path={documentIndex}
                    data-reference-id={target.referenceId}
                    id={
                      node.publicAnchor ??
                      connectionOriginAnchor([documentIndex])!
                    }
                    href={outgoingReferenceHref(cross)}
                  >
                    {cross.noteTitle} <span aria-hidden="true">↗</span>
                  </a>
                }
              />
            );
          }
          return (
            <a
              key={index}
              className="writing-connection-card"
              data-connection-path={documentIndex}
              data-reference-id={target.referenceId}
              id={node.publicAnchor ?? connectionOriginAnchor([documentIndex])!}
              href={
                local
                  ? `#${local.heading.anchor}`
                  : outgoingReferenceHref(cross!)
              }
            >
              <IslandCardContent
                title={
                  local?.heading.text ?? cross?.headingText ?? cross!.noteTitle
                }
                gated={cross?.access === "locked"}
                image={{
                  src: local?.image
                    ? assetUrl(local.image)
                    : cross?.previewImageUrl,
                  loading: "lazy",
                }}
              />
            </a>
          );
        }
        case "audio":
          return (
            <figure
              className="writing-audio"
              data-attached-audio={audioIndex.has(node.id ?? node) || undefined}
              key={`${source?.id ?? slug}:${index}:${node.assetId}`}
            >
              <AudioPlayer
                node={node}
                anchor={audioIndex.get(node.id ?? node)}
                src={resolveAudio ? undefined : assetUrl(node.assetId)}
                resolveSource={resolveAudio}
                interactive={interactive}
              />
            </figure>
          );
        case "h1":
        case "h2":
        case "h3":
        case "h4":
        case "h5":
        case "h6":
          if (quote)
            return (
              <div
                className={
                  documentIndex === 0
                    ? "writing-excerpt-title"
                    : "writing-excerpt-subheading"
                }
                key={index}
              >
                <InlineNodes
                  anchors={anchors}
                  sourceId={slug}
                  crossReferences={referenceIndex}
                  interactive={interactive}
                  nodes={node.children}
                  path={[documentIndex]}
                />
              </div>
            );
          return (
            <HeadingBlock
              audioTrigger={
                audioIndex.has(node.id ?? node) ? (
                  <AudioAttachmentSlot
                    id={node.blockId}
                    src={
                      resolveAudio
                        ? undefined
                        : assetUrl(String(value[documentIndex + 1].assetId))
                    }
                  />
                ) : undefined
              }
              anchors={anchors}
              sourceId={source?.id ?? slug}
              crossReferences={referenceIndex}
              interactive={interactive}
              key={index}
              node={node as HeadingElement}
              onOpenConnections={onOpenConnections}
              path={[documentIndex]}
              slug={slug}
            />
          );
        case "image":
          return (
            <ImageBlock
              assetUrl={assetUrl}
              images={images}
              key={index}
              node={node as ImageElement}
            />
          );
        case "image_gallery": {
          const gallery = node as ImageGalleryElement;
          const singleImage = singleImageFromGallery(gallery);
          return singleImage ? (
            <ImageBlock
              assetUrl={assetUrl}
              images={images}
              key={index}
              node={singleImage}
            />
          ) : (
            <ImageGalleryBlock
              assetUrl={assetUrl}
              images={images}
              interactive={interactive}
              key={index}
              node={gallery}
            />
          );
        }
        case "cover": {
          const cover = node as CoverElement;
          return (
            <ArticleCover
              key={`${index}:${cover.assetId}`}
              node={cover}
              assetUrl={assetUrl}
              images={images}
            />
          );
        }
        case "divider":
          return <hr key={index} />;
        case "code_block":
          return <CodeBlock key={index} node={node as CodeBlockElement} />;
        case "diagram":
          return <WritingDiagram key={index} source={node.source} />;
        case "table":
          return (
            <div className="writing-table" key={index}>
              <table>
                <tbody>
                  {node.children.map((row, r) => (
                    <tr key={r}>
                      {row.children.map((cell, c) => {
                        const Tag = cell.type;
                        return (
                          <Tag
                            key={c}
                            colSpan={cell.colSpan}
                            rowSpan={cell.rowSpan}
                            style={{ textAlign: cell.align }}
                          >
                            {cell.children.map((p, i) => (
                              <p key={i}>
                                <InlineNodes
                                  anchors={anchors}
                                  sourceId={source?.id ?? slug}
                                  crossReferences={referenceIndex}
                                  interactive={interactive}
                                  nodes={p.children}
                                  path={[documentIndex, r, c, i]}
                                />
                              </p>
                            ))}
                          </Tag>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        case "equation":
          return <EquationBlock key={index} node={node as EquationElement} />;
        case "embed":
          return (
            <EmbedBlock
              assetUrl={assetUrl}
              key={index}
              node={node as EmbedElement}
              onExpandEmbed={onExpandEmbed}
              renderers={embedRenderers}
            />
          );
        case "ul":
        case "ol":
          return (
            <ListBlock
              anchors={anchors}
              sourceId={source?.id ?? slug}
              crossReferences={referenceIndex}
              interactive={interactive}
              key={index}
              node={node as ListElement}
              path={[documentIndex]}
            />
          );
        default:
          return (
            <p key={index}>
              <InlineNodes
                anchors={anchors}
                sourceId={source?.id ?? slug}
                crossReferences={referenceIndex}
                interactive={interactive}
                nodes={(node as { children: EditorInline[] }).children}
                path={[documentIndex]}
              />
            </p>
          );
      }
    }
  };

  const renderBodyBlock = (node: EditorElement, index: number) =>
    renderBlock(node, index + 1, hasLeadCover ? index + 1 : index);
  if (quote) {
    const start = 1 + quote.openingLength;
    return (
      <ArticleAssets.Provider value={resolveAsset}>
        {body.slice(0, start).map(renderBodyBlock)}
        {start < body.length && (
          <ExcerptContinuation>
            {() =>
              body
                .slice(start)
                .map((node, i) => renderBodyBlock(node, start + i))
            }
          </ExcerptContinuation>
        )}
      </ArticleAssets.Provider>
    );
  }
  const bodyBlocks = body.map(renderBodyBlock);
  const openingPlayer =
    audioIndex.get(body[0]?.id ?? body[0]) === TITLE_AUDIO
      ? bodyBlocks.shift()
      : null;

  return (
    <ArticleAssets.Provider value={resolveAsset}>
      <AudioAttachmentProvider anchors={audioIndex}>
        <article className="writing" onClickCapture={onNavigate}>
          {hasLeadCover ? renderBlock(value[0], 0, 0) : null}
          <header className="writing-opening">
            <WritingTitle
              title={title}
              audioTrigger={
                openingPlayer ? (
                  <AudioAttachmentSlot
                    id={TITLE_AUDIO}
                    src={
                      resolveAudio
                        ? undefined
                        : assetUrl(String(body[0].assetId))
                    }
                  />
                ) : undefined
              }
              id={titleAnchor || undefined}
              onOpenConnections={
                onOpenConnections
                  ? (anchor) => onOpenConnections(null, anchor)
                  : undefined
              }
            />
            {openingPlayer}
          </header>
          {bodyBlocks}
        </article>
      </AudioAttachmentProvider>
    </ArticleAssets.Provider>
  );
};
