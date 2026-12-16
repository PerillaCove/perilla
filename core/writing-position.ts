import * as Type from "@sinclair/typebox";
import type { Static } from "@sinclair/typebox";
import { Check } from "@sinclair/typebox/value";

const fallbackBlockId = Type.Union([Type.String(), Type.Null()]);
const closed = { additionalProperties: false };
export const WritingDestinationSchema = Type.Union([
  Type.Object({ kind: Type.Literal("root") }, closed),
  Type.Object(
    { kind: Type.Literal("heading"), blockId: Type.String() },
    closed,
  ),
  Type.Object(
    {
      kind: Type.Literal("reference"),
      referenceId: Type.String(),
      fallbackBlockId,
    },
    closed,
  ),
  Type.Object(
    { kind: Type.Literal("anchor"), anchor: Type.String(), fallbackBlockId },
    closed,
  ),
  Type.Object(
    {
      kind: Type.Literal("path"),
      path: Type.Array(
        Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
        { minItems: 1 },
      ),
      origin: Type.Union([Type.Literal("reference"), Type.Literal("link")]),
      fallbackBlockId,
    },
    closed,
  ),
]);
export type WritingDestination = Static<typeof WritingDestinationSchema>;
export const WritingPositionSchema = Type.Object(
  {
    destination: Type.Union([WritingDestinationSchema, Type.Null()]),
    scrollTop: Type.Number({ minimum: 0 }),
  },
  closed,
);
export type WritingPosition = Static<typeof WritingPositionSchema>;
export type WritingEntry = { key: string; href: string };
export type WritingArrival = { key: string; position: WritingPosition };

export const headingDestination = (
  blockId: string | null,
): WritingDestination =>
  blockId ? { kind: "heading", blockId } : { kind: "root" };
export const anchorDestination = (anchor: string): WritingDestination => ({
  kind: "anchor",
  anchor,
  fallbackBlockId: null,
});

export function positionFromHash(hash: string): WritingPosition {
  let destination: WritingDestination | null = null;
  try {
    if (hash.length > 1)
      destination = anchorDestination(decodeURIComponent(hash.slice(1)));
  } catch {
    /* A malformed fragment is an ordinary root arrival. */
  }
  return { destination, scrollTop: 0 };
}

/** Whether the exact target was available; a gated preview may need another try. */
export function revealWritingPosition(
  position: WritingPosition,
  surface: {
    reveal(destination: WritingDestination): boolean;
    scroll(top: number): void;
  },
): boolean {
  const destination = position.destination;
  if (destination && surface.reveal(destination)) return true;
  if (
    destination &&
    "fallbackBlockId" in destination &&
    destination.fallbackBlockId &&
    surface.reveal(headingDestination(destination.fallbackBlockId))
  )
    return false;
  surface.scroll(position.scrollTop);
  return destination === null;
}

export function isWritingDestination(
  value: unknown,
): value is WritingDestination {
  return Check(WritingDestinationSchema, value);
}

export function isWritingPosition(value: unknown): value is WritingPosition {
  return Check(WritingPositionSchema, value);
}
