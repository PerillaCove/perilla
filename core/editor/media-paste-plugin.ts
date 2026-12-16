import { createSlatePlugin, type Descendant } from "platejs";
import { collectAssetIds } from "../asset-references";

export const MediaPastePlugin = createSlatePlugin({
  key: "writing_media_paste",
  options: {
    pendingImports: 0,
    importFragment: null as
      ((fragment: Descendant[]) => Promise<Descendant[]>) | null,
    onError: null as ((error: unknown) => void) | null,
  },
}).overrideEditor(({ editor, getOption, tf: { insertFragment } }) => ({
  transforms: {
    insertFragment(fragment, options) {
      const copy = getOption("importFragment");
      if (!copy || !collectAssetIds(fragment).length)
        return insertFragment(fragment, options);
      const selection = editor.selection
        ? editor.api.rangeRef(editor.selection, { affinity: "forward" })
        : null;
      editor.setOption(
        MediaPastePlugin,
        "pendingImports",
        getOption("pendingImports") + 1,
      );
      void copy(fragment)
        .then((result) => {
          // The host clears its capability on unmount; a late request cannot edit a different writing.
          if (getOption("importFragment") !== copy) return;
          const range = selection?.current;
          if (selection && !range) return;
          if (range) editor.tf.select(range);
          insertFragment(result, options);
        })
        .catch((error) => getOption("onError")?.(error))
        .finally(() => {
          selection?.unref();
          editor.setOption(
            MediaPastePlugin,
            "pendingImports",
            getOption("pendingImports") - 1,
          );
        });
    },
  },
}));
