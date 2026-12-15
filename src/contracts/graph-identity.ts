import type { GraphLayout, WritingIdentity } from "./types.js";

const encodeIdentity = (id: string) =>
  encodeURIComponent(JSON.stringify(id).slice(1, -1));

/** A heading only has identity within its writing; delimiters are escaped. */
export const graphNodeId = (writing: WritingIdentity, blockId: string | null) =>
  `g1:${writing.kind}:${encodeIdentity(writing.id)}:${blockId === null ? "writing" : `heading:${encodeIdentity(blockId)}`}`;

export const graphGroupId = (
  writing: WritingIdentity,
  kind: "cluster" | "caption",
) => `g1:${writing.kind}:${encodeIdentity(writing.id)}:${kind}`;

export type GraphIdentityMapping = {
  source: string;
  target: string | null;
  legacy: string;
};

/** Read old arrangements only where their former identity is unambiguous.
 * Canonical positions win; callers persist the result only on deliberate edits. */
export const remapGraphLayout = (
  layout: GraphLayout,
  identities: GraphIdentityMapping[],
): GraphLayout => {
  const legacy = new Map<string, string | null>();
  for (const identity of identities) {
    const previous = legacy.get(identity.legacy);
    legacy.set(
      identity.legacy,
      previous === undefined || previous === identity.target
        ? identity.target
        : null,
    );
  }
  const result = new Map<string, { x: number; y: number }>();
  for (const [oldId, target] of legacy) {
    const point = layout[oldId];
    if (target && point) result.set(target, point);
  }
  for (const { source, target } of identities) {
    const point = layout[source];
    if (target && point) result.set(target, point);
  }
  return Object.fromEntries(result);
};
