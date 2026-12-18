import { SearchPicker } from "./SearchPicker";
import type { WorkspaceHeading } from "../workspace-headings";
import { LABELS, USER_NOUN } from "@perilla/host/user-facing-labels";

export type WritingTargetGroup = {
  noteId: string;
  noteTitle: string;
  /** The current note contributes headings, but not a self-link to its root. */
  includeNote: boolean;
  headings: WorkspaceHeading[];
};

export type WritingTarget = {
  noteId: string;
  noteTitle: string;
  blockId: string | null;
  text: string;
  level: number | null;
};

export type FilteredWritingTargetGroup = {
  noteId: string;
  noteTitle: string;
  targets: WritingTarget[];
};

export const filterWritingTargetGroups = (
  groups: WritingTargetGroup[],
  query: string,
): FilteredWritingTargetGroup[] => {
  const needle = query.trim().toLowerCase();
  return groups.flatMap((group) => {
    const noteMatches = group.noteTitle.toLowerCase().includes(needle);
    const headings = group.headings.filter(
      (heading) =>
        !needle || noteMatches || heading.text.toLowerCase().includes(needle),
    );
    const targets: WritingTarget[] = [
      ...(group.includeNote && (!needle || noteMatches)
        ? [
            {
              noteId: group.noteId,
              noteTitle: group.noteTitle,
              blockId: null,
              text: group.noteTitle,
              level: null,
            },
          ]
        : []),
      ...headings.map((heading) => ({
        noteId: group.noteId,
        noteTitle: group.noteTitle,
        blockId: heading.blockId,
        text: heading.text,
        level: heading.level ?? null,
      })),
    ];
    return targets.length > 0
      ? [{ noteId: group.noteId, noteTitle: group.noteTitle, targets }]
      : [];
  });
};

export const WritingTargetPicker = ({
  groups,
  headingsOnly,
  selected,
  onSelect,
  onCancel,
}: {
  groups: WritingTargetGroup[];
  headingsOnly?: boolean;
  selected: { noteId: string; blockId: string | null } | null;
  onSelect(target: WritingTarget): void;
  onCancel?(): void;
}) => {
  return (
    <SearchPicker
      tone="connection"
      label={
        headingsOnly
          ? `Find a heading in another ${USER_NOUN.singular}`
          : LABELS.connectTargetPlaceholder
      }
      empty={headingsOnly ? LABELS.noHeadings : LABELS.connectNoTargets}
      onSelect={onSelect}
      onCancel={onCancel}
      groups={filterWritingTargetGroups(groups, "").map((group) => ({
        id: group.noteId,
        label: group.noteTitle,
        searchText: group.noteTitle,
        items: group.targets.map((target) => ({
          id: `${target.noteId}-${target.blockId ?? "root"}`,
          value: target,
          searchText: target.text,
          selected:
            selected?.noteId === target.noteId &&
            selected.blockId === target.blockId,
          label: (
            <span
              style={{
                paddingLeft:
                  target.level === null ? 0 : `${(target.level - 1) * 0.55}rem`,
              }}
            >
              <span className="mr-2 text-[11px] opacity-70">
                {target.blockId === null
                  ? LABELS.connectWholeNote
                  : target.level
                    ? `H${target.level}`
                    : "§"}
              </span>
              {target.text}
            </span>
          ),
        })),
      }))}
    />
  );
};
