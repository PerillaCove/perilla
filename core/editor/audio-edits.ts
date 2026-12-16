import type { SlateEditor, TElement } from "platejs";
import type { AudioElement } from "./writing-types";
import { LABELS } from "@writing-system/host/user-facing-labels";

export const audioIndex = (editor: SlateEditor, element: TElement) =>
  editor.children.findIndex(
    (node) => node === element || (element.id && node.id === element.id),
  );

export function replaceAudio(
  editor: SlateEditor,
  audio: AudioElement,
  target: TElement,
) {
  const index = audioIndex(editor, target);
  if (index < 0) throw new Error(LABELS.audio.removed);
  editor.tf.withNewBatch(() =>
    editor.tf.replaceNodes(
      { ...audio, title: editor.children[index].title } as never,
      {
        at: [index],
      },
    ),
  );
}
