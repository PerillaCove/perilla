import { isHeadingType } from "./editor/writing-document";
import type { AudioElement } from "./editor/writing-types";
import { LABELS } from "@writing-system/host/user-facing-labels";

export const TITLE_AUDIO = Symbol("writing-title");
export type AudioAnchor = string | typeof TITLE_AUDIO;
type Block = { type?: string; id?: unknown; blockId?: unknown };

export const titleAudio = (blocks: readonly Block[]) =>
  blocks[blocks[0]?.type === "cover" ? 1 : 0]?.type === "audio";

// One derived index per document revision, shared by headings and recordings.
export function audioAnchors(blocks: readonly Block[], hasTitle = true) {
  const anchors = new Map<unknown, AudioAnchor>();
  const start = blocks[0]?.type === "cover" ? 1 : 0;
  blocks.forEach((node, index) => {
    if (node.type !== "audio") return;
    const previous = blocks[index - 1];
    const anchor =
      index === start && hasTitle
        ? TITLE_AUDIO
        : isHeadingType(previous?.type) && typeof previous.blockId === "string"
          ? previous.blockId
          : undefined;
    if (anchor === undefined) return;
    anchors.set(node.id ?? node, anchor);
    if (anchor !== TITLE_AUDIO) anchors.set(previous.id ?? previous, anchor);
  });
  return anchors;
}

export const audioLabel = (node: AudioElement) =>
  node.title?.trim() || LABELS.audio.listen;
