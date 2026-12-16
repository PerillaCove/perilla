import { createSlatePlugin, ElementApi, type Descendant } from "platejs";
import {
  authoredConnectionTargetsOf,
  createBlockId,
  ownsAuthoredConnections,
} from "./writing-document";

const copyConnections = (node: Descendant): Descendant => {
  if (!ElementApi.isElement(node)) return node;
  const references = ownsAuthoredConnections(node.type)
    ? authoredConnectionTargetsOf(node)
    : [];
  return {
    ...node,
    ...(references.length
      ? {
          connections: references.map((reference) => ({
            ...reference,
            referenceId: createBlockId(),
          })),
        }
      : {}),
    children: node.children.map(copyConnections),
  };
};

/** Clipboard occurrences get new identities before any asynchronous media copy.
 * Programmatic connection insertion keeps the identity supplied by its caller. */
export const ConnectionPastePlugin = createSlatePlugin({
  key: "writing_connection_paste",
}).overrideEditor(({ tf: { insertData, insertFragment } }) => {
  let clipboard = false;
  return {
    transforms: {
      insertData(data) {
        const previous = clipboard;
        clipboard = true;
        try {
          insertData(data);
        } finally {
          clipboard = previous;
        }
      },
      insertFragment(fragment, options) {
        return insertFragment(
          clipboard ? fragment.map(copyConnections) : fragment,
          options,
        );
      },
    },
  };
});
