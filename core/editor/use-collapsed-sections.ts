import { collapsedSectionsKey } from "@writing-system/host/preferences";
import { writingViewStorage } from "../view-storage";
/**
 * Collapsing a section, which is a way of *looking* at a writing rather than
 * anything the writing is. The document never learns about it: no node
 * property, no normalization, nothing to publish. What is held is one set of
 * collapsed heading ids; the ranges they hide are derived from the live
 * document every render (heading-sections.ts).
 *
 * Hidden blocks are **stamped, not re-rendered**. A layout effect marks each
 * one with `data-section-hidden` and the stylesheet hides it — the same move
 * the connection-count effect makes in WritingEditor.tsx, and what keeps the
 * fold out of the element tree entirely: no wrapper element around every
 * block, and no fold-awareness in the eleven components that render one.
 *
 * Two invariants make a hidden range safe to edit around, and together they
 * stand in for a pile of per-key special cases:
 *
 * 1. **The selection never rests in what it cannot see.** A caret left in a
 *    hidden block — by Enter at the end of a collapsed heading, a paste, an
 *    undo — opens the sections hiding it, and a ranged selection that spans
 *    a fold opens it too, so whatever the selection holds is on screen
 *    before anything acts on it.
 * 2. **A delete never merges across a fold unseen.** The guard lives in the
 *    editor's own delete transforms (HeadingSectionPlugin), the one place
 *    every delete passes through — a keydown, an IME's beforeinput, a
 *    programmatic call — so a merge into a collapsed section opens it
 *    instead, and the next gesture acts on something visible. A Backspace
 *    that merely resets a heading to a paragraph touches nothing hidden,
 *    and passes through.
 */

import {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createTSlatePlugin, type PluginConfig } from "platejs";
import type { PlateEditor } from "platejs/react";
import type { WritingValue } from "./writing-types";
import { isHeadingType } from "./writing-document";
import {
  headingsHiding,
  hiddenBlockIndexes,
  sectionEnd,
} from "./heading-sections";

const readCollapsed = (noteId: string) => {
  try {
    const stored = writingViewStorage.getItem(collapsedSectionsKey(noteId));
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === "string")
        : [],
    );
  } catch {
    return new Set<string>();
  }
};

const blockIdOf = (node: WritingValue[number]) =>
  (node as { blockId?: string }).blockId;

type HeadingSectionConfig = PluginConfig<
  "heading_sections",
  {
    /** Whether the top-level block at this index is folded away. */
    isHidden: ((index: number) => boolean) | null;
    /** Open whatever hides the block at this index. */
    reveal: ((index: number) => void) | null;
  }
>;

/**
 * Invariant 2, in the transforms. A unit delete at the edge of a block whose
 * neighbour is hidden would merge visible words into invisible ones — so it
 * opens the fold and stops, and the next press does the ordinary thing. The
 * one delete that provably touches nothing hidden is exempt: Backspace at a
 * heading's start resets it to a paragraph (the heading plugins' own
 * `delete.start` rule), and taking that keystroke would trade a fold for an
 * edit the writer actually asked for.
 *
 * The fold state arrives through options, set by useCollapsedSections; a
 * surface that never wires them has no folds and no guard.
 */
export const HeadingSectionPlugin = createTSlatePlugin<HeadingSectionConfig>({
  key: "heading_sections",
  options: { isHidden: null, reveal: null },
}).overrideEditor(
  ({ editor, getOptions, tf: { deleteBackward, deleteForward } }) => {
    const guarded = (direction: "backward" | "forward") => {
      const { isHidden, reveal } = getOptions();
      const selection = editor.selection;
      if (!isHidden || !reveal || !selection || editor.api.isExpanded()) {
        return false;
      }
      const index = selection.anchor.path[0];
      const neighbour = direction === "backward" ? index - 1 : index + 1;
      if (!isHidden(neighbour)) return false;
      const block = editor.children[index] as { type?: string } | undefined;
      if (direction === "backward" && isHeadingType(block?.type)) return false;
      const atEdge =
        direction === "backward"
          ? editor.api.isStart(selection.anchor, [index])
          : editor.api.isEnd(selection.anchor, [index]);
      if (!atEdge) return false;
      reveal(neighbour);
      return true;
    };

    return {
      transforms: {
        deleteBackward(unit) {
          if (guarded("backward")) return;
          deleteBackward(unit);
        },
        deleteForward(unit) {
          if (guarded("forward")) return;
          deleteForward(unit);
        },
      },
    };
  },
);

/**
 * What a heading needs to draw and work its chevron, and what a reference
 * needs to travel to a heading someone has folded away. Provided by
 * WritingEditor; the defaults leave every section open, which is right for a
 * surface with no fold state of its own.
 */
export type HeadingSectionUi = {
  collapsedIds: ReadonlySet<string>;
  toggleSection(blockId: string): void;
  /** Open whatever hides this block, so travel can land on it. */
  revealBlock(blockId: string): void;
};

const NO_COLLAPSED_SECTIONS: ReadonlySet<string> = new Set<string>();

export const HeadingSectionContext = createContext<HeadingSectionUi>({
  collapsedIds: NO_COLLAPSED_SECTIONS,
  toggleSection: () => {},
  revealBlock: () => {},
});

export const useCollapsedSections = (
  editor: PlateEditor,
  value: WritingValue,
  noteId: string,
) => {
  const [collapsedIds, setCollapsedIds] = useState(() => readCollapsed(noteId));
  const hidden = useMemo(
    () => hiddenBlockIndexes(value, collapsedIds),
    [collapsedIds, value],
  );

  // Read by callbacks that must stay stable — the context value changes only
  // when the collapsed set does, so headings do not re-render as one types.
  const valueRef = useRef(value);
  valueRef.current = value;
  const collapsedRef = useRef(collapsedIds);
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;

  /**
   * State and storage move together. Only ids that still name a heading are
   * written: a collapsed heading someone deletes hides nothing either way,
   * and there is no reason to remember it forever.
   *
   * A set with the same ids is dropped rather than stored. Every call here
   * makes a fresh Set, so React would re-render on identity alone — and a
   * re-render that puts the caret back where it was is a selection change,
   * which is what asks for the next reveal. Refusing the no-op is what makes
   * that circle impossible rather than merely unlikely.
   */
  const apply = useCallback(
    (next: Set<string>) => {
      const current = collapsedRef.current;
      if (
        next.size === current.size &&
        [...next].every((id) => current.has(id))
      ) {
        return;
      }
      collapsedRef.current = next;
      setCollapsedIds(next);
      try {
        const live = [...next].filter((id) =>
          valueRef.current.some((node) => blockIdOf(node) === id),
        );
        if (live.length === 0) {
          writingViewStorage.removeItem(collapsedSectionsKey(noteId));
        } else {
          writingViewStorage.setItem(collapsedSectionsKey(noteId), JSON.stringify(live));
        }
      } catch {
        // Preference only; losing it costs a click.
      }
    },
    [noteId],
  );

  /** Open every section hiding a block in [from, to] — one apply, not many. */
  const revealSpan = useCallback(
    (from: number, to: number) => {
      const hiding = new Set<string>();
      for (let index = from; index <= to; index += 1) {
        if (!hiddenRef.current.has(index)) continue;
        headingsHiding(valueRef.current, collapsedRef.current, index).forEach(
          (blockId) => hiding.add(blockId),
        );
      }
      if (hiding.size === 0) return;
      apply(new Set([...collapsedRef.current].filter((id) => !hiding.has(id))));
    },
    [apply],
  );

  const revealIndex = useCallback(
    (index: number) => revealSpan(index, index),
    [revealSpan],
  );

  const revealBlock = useCallback(
    (blockId: string) => {
      const index = valueRef.current.findIndex(
        (node) => blockIdOf(node) === blockId,
      );
      if (index !== -1) revealIndex(index);
    },
    [revealIndex],
  );

  const toggleSection = useCallback(
    (blockId: string) => {
      const next = new Set(collapsedRef.current);
      if (next.delete(blockId)) {
        apply(next);
        return;
      }
      next.add(blockId);

      // The selection cannot keep holding what is about to disappear —
      // whether it sits inside the section or merely reaches across it —
      // and the heading is the nearest place where it still means the same
      // thing.
      const current = valueRef.current;
      const index = current.findIndex((node) => blockIdOf(node) === blockId);
      const stop = index === -1 ? -1 : sectionEnd(current, index);
      const selection = editor.selection;
      const headingEnd = index === -1 ? undefined : editor.api.end([index]);
      if (headingEnd && selection) {
        const lo = Math.min(selection.anchor.path[0], selection.focus.path[0]);
        const hi = Math.max(selection.anchor.path[0], selection.focus.path[0]);
        if (lo < stop && hi > index) editor.tf.select(headingEnd);
      }
      apply(next);
    },
    [apply, editor],
  );

  // The plugin's window into this hook's state (see HeadingSectionPlugin).
  useEffect(() => {
    editor.setOption(HeadingSectionPlugin, "isHidden", (index: number) =>
      hiddenRef.current.has(index),
    );
    editor.setOption(HeadingSectionPlugin, "reveal", revealIndex);
    return () => {
      editor.setOption(HeadingSectionPlugin, "isHidden", null);
      editor.setOption(HeadingSectionPlugin, "reveal", null);
    };
  }, [editor, revealIndex]);

  /**
   * The hidden blocks, marked on the elements Plate has rendered. Resolved
   * through the editor's own node → DOM mapping rather than by indexing the
   * editable's children, which the library is free to group.
   */
  const stampedRef = useRef(new Set<HTMLElement>());
  useLayoutEffect(() => {
    const stamped = new Set<HTMLElement>();
    hidden.forEach((index) => {
      const node = editor.children[index];
      if (!node) return;
      let element: HTMLElement | null = null;
      try {
        element = editor.api.toDOMNode(node) ?? null;
      } catch {
        // Not rendered right now; the next change stamps it.
      }
      if (!element) return;
      if (element.dataset.sectionHidden !== "true") {
        element.dataset.sectionHidden = "true";
      }
      stamped.add(element);
    });
    // Only what was hidden a moment ago is marked open, so the reveal
    // animation plays on reveal and never while typing.
    stampedRef.current.forEach((element) => {
      if (stamped.has(element) || !element.isConnected) return;
      element.dataset.sectionHidden = "false";
    });
    stampedRef.current = stamped;
  }, [editor, hidden]);

  // Invariant 1: the selection never rests in what it cannot see. A span
  // check covers both halves at once — a collapsed caret is a span of one,
  // and an expanded selection reaching across a fold opens it, so what the
  // selection holds is visible before any edit lands on it.
  useEffect(() => {
    const onSelectionChange = () =>
      // The timeout lets Plate absorb the DOM selection first.
      window.setTimeout(() => {
        const selection = editor.selection;
        if (!selection) return;
        revealSpan(
          Math.min(selection.anchor.path[0], selection.focus.path[0]),
          Math.max(selection.anchor.path[0], selection.focus.path[0]),
        );
      }, 0);
    document.addEventListener("selectionchange", onSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", onSelectionChange);
  }, [editor, revealSpan]);

  const ui = useMemo<HeadingSectionUi>(
    () => ({ collapsedIds, toggleSection, revealBlock }),
    [collapsedIds, revealBlock, toggleSection],
  );

  return { ui, revealBlock, revealIndex };
};
