import { isLocalEndpoint } from "./connection-model";
import { useEffect, useRef, type MutableRefObject } from "react";
import type { PlateEditor } from "platejs/react";
import type { WritingConnection, WritingValue } from "./writing-types";
import type { GraphNode } from "./connection-graph-model";
import { visitConnectionOccurrences } from "./connection-occurrences";
import { computeHeadingAnchors } from "../article-model";
import { scrollToElement } from "../scroll-to-element";
import { NAV_FLASH_MS } from "../navigation-flash";
import { useStableHandler } from "./use-stable-handler";
import { sourceDestination, graphDestination } from "./connection-navigation";
import {
  headingDestination,
  revealWritingPosition,
  type WritingDestination,
} from "../writing-position";

/** Human controls and host-driven navigation share the same reveal and travel actions. */
export function useEditorReveal({
  editor,
  editorRootRef,
  valueRef,
  sections,
  connections,
  onOpenNote,
}: {
  editor: PlateEditor;
  editorRootRef: MutableRefObject<HTMLDivElement | null>;
  valueRef: MutableRefObject<WritingValue>;
  sections: { revealBlock(id: string): void; revealIndex(index: number): void };
  connections: WritingConnection[];
  onOpenNote(
    id: string,
    destination: WritingDestination,
    source?: WritingDestination,
  ): void;
}) {
  const frames = useRef(new Set<number>());
  useEffect(
    () => () => {
      frames.current.forEach(cancelAnimationFrame);
      frames.current.clear();
    },
    [],
  );
  const afterReveal = (action: () => void) => {
    const frame = requestAnimationFrame(() => {
      frames.current.delete(frame);
      action();
    });
    frames.current.add(frame);
  };
  const navigateToHeading = (
    blockId: string | null,
    options?: { flash?: boolean },
  ) => {
    if (!blockId) {
      const title = editorRootRef.current?.querySelector(
        "[data-writing-title]",
      );
      if (title) scrollToElement(title);
      return Boolean(title);
    }
    if (!valueRef.current.some((node) => node.blockId === blockId))
      return false;
    // A heading rolled up inside a collapsed section is still a place in the
    // writing: the sections hiding it open first, and the frame after that
    // is when the DOM has caught up enough to scroll to.
    sections.revealBlock(blockId);
    afterReveal(() => {
      const target = editorRootRef.current?.querySelector(
        `[data-heading-block-id="${CSS.escape(blockId)}"]`,
      );
      if (!(target instanceof HTMLElement)) return;
      scrollToElement(target);
      target.focus({ preventScroll: true });
      if (!options?.flash) return;
      // The flash without the caret: arriving from a pill or a marker row
      // is looking, not editing. Same Plate feedback as every arrival.
      const index = valueRef.current.findIndex(
        (node) => (node as { blockId?: string }).blockId === blockId,
      );
      if (index === -1) return;
      editor.tf.navigation.flashTarget({
        duration: NAV_FLASH_MS,
        target: { path: [index], type: "node" },
      });
    });
    return true;
  };

  /**
   * Travelling to the inline a prose connection derives from. Block-owned
   * heading occurrences instead travel through the heading helper below. The travel is ours
   * (scroll-to-element.ts, as every travel here is); the highlight that
   * says "this one" is Plate's own navigation feedback, which owns the
   * attributes, the timing, and the clearing — writing.css only paints it.
   */
  const revealInlineAt = (
    path: number[],
    origin: WritingConnection["origin"],
  ): boolean => {
    const entry = editor.api.node(path);
    if (!entry) return false;
    // The inline may sit in a section that is rolled up; open it, or the
    // travel would land on something with no place on the screen. The
    // navigate waits a frame with the scroll: selecting in the same commit
    // would have Plate resolve a DOM range inside a block the un-stamping
    // effect has not shown yet.
    sections.revealIndex(path[0]);
    afterReveal(() => {
      // Plate's own travel transform: it selects, focuses, and flashes in
      // one act. For a link, the caret landing in it is the point —
      // clicking a link in the editor opens it rather than putting the
      // cursor there, so arriving with the cursor placed is what makes
      // "remove the link" reachable (⌘K, Remove link). A reference is a
      // non-editable pill: the caret has no seat there, so the flash is the
      // whole message. Only the scroll is ours, because every travel on
      // these surfaces goes through scroll-to-element.ts.
      editor.tf.navigation.navigate({
        flash: { duration: NAV_FLASH_MS },
        scroll: false,
        ...(origin === "link"
          ? { select: editor.api.start(path) }
          : { focus: false }),
        target: { path, type: "node" },
      });
      try {
        const element = editor.api.toDOMNode(entry[0]);
        if (element) scrollToElement(element);
      } catch {
        // Not rendered right now; the flash has already done what it can.
      }
    });
    return true;
  };

  const revealConnectionInline = (connection: WritingConnection): boolean => {
    if (!isLocalEndpoint(connection, connection.source)) return false;
    return revealLocal(sourceDestination(connection));
  };

  /**
   * A graph pill is a place in this writing, and clicking it travels there —
   * never away. The writing's own heading pill is the heading; a foreign or
   * missing pill is the inline its first connection derives from, where the
   * link itself or the heading's marker offers the actual leaving.
   */
  const revealGraphNode = (node: GraphNode) => {
    const destination = graphDestination(node, connections);
    if (destination) revealLocal(destination);
  };

  const followConnection = useStableHandler(
    (
      connection: WritingConnection,
      source: WritingDestination = sourceDestination(connection),
    ) => {
      if (connection.target.state === "missing") {
        revealConnectionInline(connection);
        return;
      }
      onOpenNote(
        connection.target.writing.id,
        headingDestination(connection.target.place.blockId),
        source,
      );
    },
  );
  const revealDestination = useStableHandler(
    (destination: WritingDestination): boolean => {
      if (destination.kind === "root") return navigateToHeading(null);
      if (destination.kind === "heading")
        return navigateToHeading(destination.blockId, { flash: true });
      let path = destination.kind === "path" ? destination.path : undefined;
      let origin: WritingConnection["origin"] =
        destination.kind === "path" ? destination.origin : "reference";
      if (destination.kind === "reference" || destination.kind === "anchor") {
        visitConnectionOccurrences(
          editor.children as WritingValue,
          (occurrence) => {
            if (
              (destination.kind === "reference" &&
                occurrence.origin === "reference" &&
                occurrence.target.referenceId === destination.referenceId) ||
              (destination.kind === "anchor" &&
                occurrence.publicAnchor === destination.anchor)
            ) {
              path = occurrence.referencePath;
              origin = occurrence.origin;
            }
          },
        );
      }
      if (path?.length && revealInlineAt(path, origin)) return true;
      if (destination.kind === "anchor") {
        const heading = computeHeadingAnchors(
          editor.children as WritingValue,
        ).find((entry) => entry.anchor === destination.anchor);
        if (heading) return navigateToHeading(heading.blockId, { flash: true });
      }
      return false;
    },
  );
  const cancelReveal = useStableHandler(() => {
    frames.current.forEach(cancelAnimationFrame);
    frames.current.clear();
  });
  const revealLocal = (destination: WritingDestination) =>
    revealWritingPosition(
      { destination, scrollTop: 0 },
      { reveal: revealDestination, scroll: () => {} },
    );
  return {
    navigateToHeading,
    revealInlineAt,
    revealConnectionInline,
    revealGraphNode,
    followConnection,
    revealDestination,
    cancelReveal,
  };
}
