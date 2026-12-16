import {
  normalizeWritingDocument,
  isRecord,
  WRITING_DOCUMENT_SCHEMA_VERSION,
} from "@writing-system/core/editor/writing-document";
import {
  getEmbedDefinition,
  normalizeEmbedProps,
} from "@writing-system/core/embed-registry";

// Refuse an incompatible draft before normalization can drop a block and autosave it.
export function checkDocument(document: unknown) {
  if (
    isRecord(document) &&
    "schemaVersion" in document &&
    document.schemaVersion !== WRITING_DOCUMENT_SCHEMA_VERSION
  )
    throw new Error(
      "Unsupported document version. Open this library in a compatible editor.",
    );
  const blocks =
    isRecord(document) && !Array.isArray(document) ? document.value : document;
  if (!Array.isArray(blocks)) throw new Error("Unknown document format");
  for (const block of blocks) {
    if (block?.type !== "embed") continue;
    const definition = getEmbedDefinition(block.component);
    if (!definition || !normalizeEmbedProps(definition, block.props))
      throw new Error(
        "Unsupported embed. The original draft was left untouched.",
      );
  }
  const { value } = normalizeWritingDocument(document);
  if (
    value.length !== blocks.length ||
    value.some(
      (node, i) =>
        node.type !== (blocks[i]?.type === "h1" ? "h2" : blocks[i]?.type),
    )
  )
    throw new Error(
      "Unsupported block. The original draft was left untouched.",
    );
  return value;
}
