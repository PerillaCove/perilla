import type { HeadingAnchor } from "@writing-system/host/contracts";

// Saved snapshots replace their arrays; unchanged headings reuse their lookup.
const directories = new WeakMap<
  readonly HeadingAnchor[],
  ReadonlyMap<string, HeadingAnchor>
>();

export function headingByBlockId(
  headings: readonly HeadingAnchor[] | undefined,
  blockId: string,
): HeadingAnchor | undefined {
  if (!headings) return undefined;
  let directory = directories.get(headings);
  if (!directory) {
    directory = new Map(headings.map((heading) => [heading.blockId, heading]));
    directories.set(headings, directory);
  }
  return directory.get(blockId);
}
