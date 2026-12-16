import {
  useMemo,
  useState,
  useEffect,
  useRef,
  Suspense,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { Edition } from "../Reading";
import { PublishedDiagrams } from "@writing-system/core/WritingDiagram";
import { SidebarShell } from "@writing-system/core/SidebarShell";
import {
  ConnectionPreview,
  useConnectionPreview,
} from "@writing-system/core/connection-preview";
import {
  crossesWritings,
  isLocalEndpoint,
} from "@writing-system/core/editor/connection-model";
import type { GraphNode } from "@writing-system/core/editor/ConnectionGraph";
import { ReaderGraph, ReaderGraphOverlay } from "@writing-system/core/reader/reader-graph";
import { useGraphLayout } from "@writing-system/core/editor/connection-graph-layout";
import { buildHeadingIndex } from "@writing-system/core/editor/heading-index";
import {
  connectionAtPath,
  connectionCountAt,
  connectionCountsByBlockId,
  type ConnectionRow,
} from "@writing-system/core/editor/extract-connections";
import { connectionTargetNodeId } from "@writing-system/core/editor/connection-graph-model";
import { ConnectionsPopover } from "@writing-system/core/editor/components/ConnectionsPopover";
import { OutlinePanel } from "@writing-system/core/editor/components/OutlinePanel";
import { useActiveOutline } from "@writing-system/core/editor/use-active-outline";
import { useDismissOnOutside } from "@writing-system/core/editor/use-dismiss-on-outside";
import { useConnectionsPopover } from "@writing-system/core/editor/use-connections-popover";
import { revealReaderDestination } from "@writing-system/core/reader/reader-reveal";
import type { WritingConnection } from "@writing-system/core/editor/writing-types";
import {
  outgoingReferenceHref,
  outgoingReferenceIndex,
} from "@writing-system/core/article-model";
import {
  FoldResizeHandle,
  PANEL_CONNECTED_DEFAULT_WIDTH,
  PANEL_DEFAULT_WIDTH,
  PanelResizeHandle,
  RestoreConnectionsButton,
  closeFoldSmoothly,
  openFoldSmoothly,
  useConnectionFoldHeight,
  useConnectionPanelWidth,
} from "@writing-system/core/connections-panel";
import { ThemeToggle } from "@writing-system/core/ThemeToggle";
import { LABELS } from "../features/writing/user-facing-labels";
import { BrandMark } from "../features/writing/BrandMark";
import {
  SIDEBAR_LABEL_CLASS,
  SidebarChrome,
} from "@writing-system/core/sidebar-chrome";
import { WritingArticle } from "@writing-system/core/WritingArticle";
import { FindInNoteBar } from "@writing-system/core/editor/components/FindInNoteBar";
import { useReaderFind } from "@writing-system/core/reader/reader-find";
import { useReaderTheme } from "@writing-system/core/reader/reader-theme";
import {
  headingDestination,
  revealWritingPosition,
  type WritingDestination,
} from "@writing-system/core/writing-position";
import {
  sourceDestination,
  graphDestination,
} from "@writing-system/core/editor/connection-navigation";
import {
  extractPublishedConnections,
  hydratePublishedIncomingConnections,
  publishedSourceAnchor,
} from "@writing-system/core/published-connections";

type ReadingLocation = { href: string; destination?: WritingDestination };

export function ReaderApp({ edition }: { edition: Edition }) {
  const { page: data, directory, files, diagrams, incoming } = edition;
  const [emphasizedNodeId, setEmphasizedNodeId] = useState<string | null>(null);
  const { theme, toggleTheme } = useReaderTheme();
  const [graphExpanded, setGraphExpanded] = useState(false);
  // Below lg the connections panel folds away by default so the writing keeps
  // the viewport.
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const outlineRef = useRef<HTMLDivElement | null>(null);
  const outlineButtonRef = useRef<HTMLSpanElement | null>(null);
  const articleRef = useRef<HTMLDivElement | null>(null);
  // The find container is the article alone — never the world strip, the
  // list, or the graph, which is the whole point of taking ⌘F over
  // (reader-find.ts).
  const findArticleRef = useRef<HTMLDivElement | null>(null);

  const find = useReaderFind(findArticleRef, data.slug);
  function goToReadingLocation({ href, destination }: ReadingLocation) {
    setOutlineOpen(false);
    const url = new URL(href, location.href);
    if (url.pathname === location.pathname && destination) {
      history.pushState(null, "", href);
      revealReaderDestination(articleRef.current, destination);
    } else location.assign(href);
  }
  const {
    value,
    headings,
    connections,
    graphConnections,
    allConnections,
    anchorsByBlockId,
    crossRefs,
  } = useMemo(() => {
    const normalized = data.value;
    const headings = buildHeadingIndex(data.slug, normalized);
    const entry = directory.find((item) => item.slug === data.slug)!;
    const refs = outgoingReferenceIndex(data.crossReferences, directory);
    const outgoing = extractPublishedConnections({
      ...data,
      writings: directory,
    });
    const publishedIncoming = hydratePublishedIncomingConnections({
      ...data,
      headings,
      incoming,
    });
    return {
      value: normalized,
      headings,
      connections: outgoing,
      graphConnections: outgoing.filter(crossesWritings),
      allConnections: [...outgoing, ...publishedIncoming],
      anchorsByBlockId: new Map(
        entry.headingAnchors.map((entry) => [entry.blockId, entry.anchor]),
      ),
      crossRefs: refs,
    };
  }, [data, directory, incoming]);
  const hasPanel = graphConnections.length > 0;
  const connectionCounts = useMemo(
    () => connectionCountsByBlockId(allConnections),
    [allConnections],
  );
  const titleConnectionCount = useMemo(
    () => connectionCountAt(null, allConnections),
    [allConnections],
  );

  useDismissOnOutside(outlineOpen, () => setOutlineOpen(false), [
    outlineRef,
    outlineButtonRef,
  ]);
  const activeOutlineId = useActiveOutline(true, headings, articleRef);
  useEffect(() => {
    // Onto the marker button, never the heading: the retired heading-level
    // recipe is still baked into already-published pages' CSS, and must
    // find nothing to match (writing.css). Scoped to the live article; the
    // hidden static copy underneath renders no marker at all.
    const elements = articleRef.current?.querySelectorAll<HTMLElement>(
      "[data-heading-block-id]",
    );
    elements?.forEach((element) => {
      const marker = element.querySelector<HTMLElement>(
        ".writing-connection-marker",
      );
      if (!marker) return;
      const blockId = element.dataset.headingBlockId;
      const count = blockId ? (connectionCounts.get(blockId) ?? 0) : 0;
      if (count > 0) marker.dataset.connectionCount = String(count);
      else delete marker.dataset.connectionCount;
    });
    const titleMarker = articleRef.current?.querySelector<HTMLElement>(
      ".writing-title .writing-connection-marker",
    );
    if (titleMarker) {
      if (titleConnectionCount > 0) {
        titleMarker.dataset.connectionCount = String(titleConnectionCount);
      } else delete titleMarker.dataset.connectionCount;
    }
  }, [connectionCounts, titleConnectionCount]);

  const panelWidth = useConnectionPanelWidth(
    "writing-system-reader-connections-width",
    hasPanel ? PANEL_CONNECTED_DEFAULT_WIDTH : PANEL_DEFAULT_WIDTH,
  );
  const fold = useConnectionFoldHeight(
    "writing-system-reader-connections-height",
  );

  const graphLayout = useGraphLayout(data.slug, undefined);
  const headingLocation = (blockId: string | null): ReadingLocation => {
    const anchor = blockId ? anchorsByBlockId.get(blockId) : null;
    return {
      href: `/writing/${data.slug}/${anchor ? `#${encodeURIComponent(anchor)}` : ""}`,
      destination: headingDestination(blockId),
    };
  };

  /**
   * A graph pill is a place in this article, and clicking it travels there —
   * never off the page. Its own heading pill is the heading; a foreign pill
   * is the inline its first connection derives from, where the link itself
   * or the heading's marker offers the actual leaving.
   */
  const revealGraphNode = (node: GraphNode) => {
    const destination = graphDestination(node, graphConnections);
    if (destination)
      revealWritingPosition(
        { destination, scrollTop: 0 },
        {
          reveal: (target) =>
            revealReaderDestination(articleRef.current, target),
          scroll: () => {},
        },
      );
  };

  // The fold's own pill handler steps the fold aside after the travel —
  // it covers the very words it just flashed — while the expanded overlay
  // stays put.
  const revealFoldGraphNode = (node: GraphNode) => {
    revealGraphNode(node);
    closeFoldSmoothly(fold.foldRef.current, () => setConnectionsOpen(false));
  };

  const toggleConnectionsFold = () => {
    if (connectionsOpen) {
      closeFoldSmoothly(fold.foldRef.current, () => setConnectionsOpen(false));
      return;
    }
    setConnectionsOpen(true);
    openFoldSmoothly(fold.foldRef.current);
  };

  const connectionLocation = (
    connection: WritingConnection,
    direction: ConnectionRow["direction"],
  ): ReadingLocation | null => {
    if (direction === "incoming") {
      const anchor = publishedSourceAnchor(connection);
      const destination = sourceDestination(connection);
      if (
        !anchor &&
        destination.kind === "heading" &&
        isLocalEndpoint(connection, connection.source)
      )
        return headingLocation(destination.blockId);
      return {
        href: `/writing/${connection.source.writing.id}/${anchor ? `#${encodeURIComponent(anchor)}` : ""}`,
        destination,
      };
    }
    const { target } = connection;
    const { blockId } = target.place;
    if (isLocalEndpoint(connection, target)) return headingLocation(blockId);
    if (!blockId) return { href: `/writing/${target.writing.id}/` };
    const ref = crossRefs.resolve({
      referenceId: connection.referenceId ?? "",
      targetNoteId: target.writing.id,
      targetBlockId: blockId,
    });
    return ref ? { href: outgoingReferenceHref(ref) } : null;
  };

  const connectionPreview = useConnectionPreview(
    findArticleRef,
    (element) => {
      if (element.classList.contains("writing-connection-card")) return null;
      const path = element.dataset.connectionPath?.split(".").map(Number);
      const connection = path ? connectionAtPath(connections, path) : null;
      if (!connection || connection.target.state !== "resolved") return null;
      const target = connection.target;
      const location = connectionLocation(connection, "outgoing");
      if (!location) return null;
      const sameIsland = isLocalEndpoint(connection, target);

      const entry = directory.find((item) => item.slug === target.writing.id);
      if (!entry && !sameIsland) return null;
      const heading = target.place.blockId ? target.text : null;
      return {
        sameIsland,
        title: heading ?? entry?.title ?? target.title ?? target.text,
        graphNodeId: sameIsland
          ? undefined
          : connectionTargetNodeId(connection),

        imageUrl: entry?.previewImageUrl ?? null,
        href: location.href,
        onNavigate: () => goToReadingLocation(location),
      };
    },
    data,
  );
  // ── A heading or title marker's own list ── (shared machinery; the hook).
  const connectionsPopover = useConnectionsPopover(allConnections);
  const closeConnectionsPopover = connectionsPopover.close;
  // A data swap remounts the article; an anchor into the old one would
  // place the list over nothing.
  useEffect(
    () => closeConnectionsPopover(),
    [closeConnectionsPopover, data.slug],
  );

  /** Back from either end of a connection returns to the marker that opened it. */
  const selectConnectionRow = (row: ConnectionRow) => {
    connectionsPopover.close();
    const location = connectionLocation(row.connection, row.direction);
    if (location) void goToReadingLocation(location);
  };

  /**
   * The prose answering in the graph: while the pointer rests on a
   * connection-bearing inline, its pill holds its neighborhood. One
   * direction only — hovering a pill never reaches back into the article.
   */
  const onArticlePointerOver = (event: ReactPointerEvent<HTMLDivElement>) => {
    const inline =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-connection-path]")
        : null;
    if (!inline) return;
    const path = (inline.getAttribute("data-connection-path") ?? "")
      .split(".")
      .map(Number);
    const connection = connectionAtPath(graphConnections, path);
    setEmphasizedNodeId(connection ? connectionTargetNodeId(connection) : null);
  };
  const onArticlePointerOut = (event: ReactPointerEvent<HTMLDivElement>) => {
    const inline =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-connection-path]")
        : null;
    if (!inline) return;
    // Moving between an inline's own children is not leaving it.
    if (
      event.relatedTarget instanceof Node &&
      inline.contains(event.relatedTarget)
    ) {
      return;
    }
    setEmphasizedNodeId(null);
  };
  const outline = (presentation: "sidebar" | "popover") =>
    headings.length > 0 ? (
      <OutlinePanel
        activeBlockId={activeOutlineId}
        root={{
          title: data.title,
          onSelect: () => void goToReadingLocation(headingLocation(null)),
        }}
        headings={headings}
        onSelect={(blockId) =>
          void goToReadingLocation(headingLocation(blockId))
        }
        presentation={presentation}
        onClose={
          presentation === "popover" ? () => setOutlineOpen(false) : undefined
        }
      />
    ) : null;

  const sidebarContent = () => (
    <SidebarShell
      header={
        <SidebarChrome
          theme={theme}
          onToggleTheme={toggleTheme}
          brandHref="/"
        />
      }
    >
      {outline("sidebar")}
    </SidebarShell>
  );
  return (
    <div
      className={`reader-shell fixed inset-0 grid h-dvh grid-cols-[minmax(0,1fr)] overflow-hidden bg-nl-bg text-sm text-nl-ink lg:grid-rows-1 ${
        hasPanel
          ? "grid-rows-[auto_minmax(0,1fr)_auto] lg:grid-cols-[248px_minmax(0,1fr)_var(--nl-connections-w)]"
          : "grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[248px_minmax(0,1fr)]"
      }`}
      ref={panelWidth.containerRef}
      style={
        {
          "--nl-connections-w": panelWidth.collapsed
            ? "0px"
            : `${panelWidth.width}px`,
        } as never
      }
    >
      <header className="nl-chrome flex flex-wrap min-w-0 items-center justify-between gap-2 border-b border-nl-line py-2 pl-5 pr-4 lg:hidden">
        <BrandMark href="/" />
        <div className="flex items-center gap-2">
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </header>
      <aside className="nl-chrome hidden min-h-0 border-r border-nl-line-soft lg:flex lg:flex-col">
        {sidebarContent()}
      </aside>

      {hasPanel && panelWidth.collapsed ? (
        <RestoreConnectionsButton
          panelId="reader-connections"
          onClick={panelWidth.toggleCollapsed}
        />
      ) : null}

      <section
        className="writing-scroll min-h-0 min-w-0 overflow-y-auto"
        ref={articleRef}
      >
        <div className="nl-chrome relative flex min-h-[45px] flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-nl-line-soft px-4 py-2 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {headings.length > 0 ? (
              <span ref={outlineButtonRef} className="lg:hidden">
                <button
                  aria-expanded={outlineOpen}
                  aria-label={LABELS.outline}
                  className={`inline-flex h-[30px] items-center justify-center rounded-[7px] px-2 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent ${
                    outlineOpen
                      ? "bg-nl-accent-soft text-nl-accent-ink"
                      : "text-nl-ink-2 hover:bg-nl-hover hover:text-nl-ink"
                  }`}
                  onClick={() => setOutlineOpen((open) => !open)}
                  onMouseDown={(event) => event.preventDefault()}
                  title={LABELS.outline}
                  type="button"
                >
                  <span
                    aria-hidden="true"
                    className="fa-solid fa-bars-staggered"
                  />
                </button>
              </span>
            ) : null}

            <a
              href="/"
              className="text-[13px] font-medium text-nl-ink-2 hover:text-nl-accent-ink"
            >
              All islands
            </a>
          </div>
          {outlineOpen && headings.length > 0 ? (
            <div
              className={`absolute left-4 top-full z-40 mt-2 sm:left-6 lg:hidden`}
              ref={outlineRef}
            >
              {outline("popover")}
            </div>
          ) : null}
        </div>

        <div
          ref={connectionPreview.attach}
          className="reader-live-article writing-column"
          onPointerOut={onArticlePointerOut}
          onPointerOver={onArticlePointerOver}
        >
          <PublishedDiagrams.Provider value={new Map(diagrams)}>
            <WritingArticle
              source={{ kind: "published", id: data.slug }}
              assetUrl={(id) => files[id]}
              crossReferences={data.crossReferences}
              writings={directory}
              interactive
              onOpenConnections={connectionsPopover.open}
              slug={data.slug}
              title={data.title}
              value={value}
            />
          </PublishedDiagrams.Provider>
        </div>
      </section>

      <ConnectionPreview controller={connectionPreview} />
      {/* The title/heading marker's list, anchored under its "⟂ n". */}
      {connectionsPopover.placement && connectionsPopover.rows.length > 0 ? (
        <ConnectionsPopover
          onSelect={selectConnectionRow}
          placement={connectionsPopover.placement}
          ref={connectionsPopover.panelRef}
          rows={connectionsPopover.rows}
        />
      ) : null}

      {/* ⌘F's answer, floating where the browser's bar would stand. */}
      {find.open ? (
        <div className="fixed right-3 top-3 z-50">
          <FindInNoteBar
            activeIndex={find.activeIndex}
            inputRef={find.inputRef}
            onClose={find.close}
            onQueryChange={find.setQuery}
            onStep={find.step}
            query={find.query}
            total={find.total}
          />
        </div>
      ) : null}
      {graphExpanded ? (
        <Suspense fallback={null}>
          <ReaderGraphOverlay
            connections={graphConnections}
            onClose={() => setGraphExpanded(false)}
            onOverridesChange={graphLayout.apply}
            onReset={graphLayout.reset}
            resetVersion={graphLayout.resetVersion}
            onSelectNode={revealGraphNode}
            overrides={graphLayout.overrides}
          />
        </Suspense>
      ) : null}
      {hasPanel ? (
        <aside
          id="reader-connections"
          className={`relative flex min-h-0 min-w-0 flex-col border-t border-nl-line-soft bg-nl-bg lg:border-l lg:border-t-0 ${panelWidth.collapsed ? "lg:hidden" : ""}`}
        >
          <PanelResizeHandle
            onPointerDown={panelWidth.onHandlePointerDown}
            onReset={panelWidth.resetWidth}
          />
          {/* Below lg the panel docks under the article as the same fold the
              editor's panel wears (src/features/writing/editor/WritingEditor.tsx).
              Without it a phone reached no connections at all — and so had no
              way on to another published writing. Its top edge drags, the way
              the panel's inner edge does beside the writing. */}
          {connectionsOpen ? (
            <FoldResizeHandle
              onPointerDown={fold.onHandlePointerDown}
              onReset={fold.resetHeight}
            />
          ) : null}
          <button
            aria-expanded={connectionsOpen}
            className={`flex w-full shrink-0 items-center justify-between px-4 py-2.5 ${SIDEBAR_LABEL_CLASS} transition hover:text-nl-ink lg:hidden`}
            onClick={toggleConnectionsFold}
            type="button"
          >
            <span>{LABELS.connections}</span>
            <span>{connectionsOpen ? "▾" : "▸"}</span>
          </button>
          <div
            className={`${
              connectionsOpen ? "flex" : "hidden"
            } h-[var(--nl-fold-h,250px)] max-h-[var(--nl-fold-h,45dvh)] min-h-0 flex-col overflow-y-auto lg:flex lg:h-auto lg:max-h-none lg:flex-1 lg:overflow-visible`}
            ref={fold.foldRef}
            style={
              fold.height
                ? ({ "--nl-fold-h": `${fold.height}px` } as never)
                : undefined
            }
          >
            <ReaderGraph
              key={data.slug}
              folded={!connectionsOpen}
              collapsed={panelWidth.collapsed}
              connections={graphConnections}
              emphasizedNodeId={
                emphasizedNodeId ??
                connectionPreview.active?.details.graphNodeId
              }
              onExpand={() => setGraphExpanded(true)}
              onCollapse={panelWidth.toggleCollapsed}
              onOverridesChange={graphLayout.apply}
              onReset={graphLayout.reset}
              resetVersion={graphLayout.resetVersion}
              onSelectNode={revealFoldGraphNode}
              overrides={graphLayout.overrides}
            />
          </div>
        </aside>
      ) : null}
    </div>
  );
}
