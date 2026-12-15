import type { HeadingIndexEntry } from "./writing-types";

export type HeadingGroup = {
  noteId: string;
  noteTitle: string | null;
  headings: HeadingIndexEntry[];
};

/** Matches heading text, or keeps a whole outline when its note title wins. */
export const filterHeadingGroups = (
  groups: HeadingGroup[],
  query: string,
): HeadingGroup[] => {
  const needle = query.trim().toLowerCase();
  return groups
    .map((group) => {
      if (!needle) return group;
      if (group.noteTitle?.toLowerCase().includes(needle)) return group;
      return {
        ...group,
        headings: group.headings.filter((heading) =>
          heading.text.toLowerCase().includes(needle),
        ),
      };
    })
    .filter((group) => group.headings.length > 0);
};
