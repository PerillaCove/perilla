import {
  connectionPath,
  connectionAnchor,
  crossesWritings,
  isLocalEndpoint,
} from "../connection-model";
/**
 * A connected title or heading's own list, opened from its "⟂ n" marker:
 * every connection touching that place, gathered by the other note with each
 * distinct end kept as a door. This is where navigation lives now that graph
 * pills travel within the page — the arrow on each row is the sign that
 * choosing one leaves it.
 *
 * Shared and presentational: rows in, chosen row out. Each surface owns the
 * state, the portal, the placement, and what "navigate" means there.
 */

import { forwardRef, type CSSProperties } from "react";
import type { ConnectionRow } from "../extract-connections";
import type { PopoverPlacement } from "../popover-placement";
import { isConnectionOriginAnchor } from "../writing-document";
import { NoteChip } from "../../connections-panel";
import { LABELS } from "@writing-system/host/user-facing-labels";

type DisplayRow = {
  count: number;
  incoming: boolean;
  key: string;
  outgoing: boolean;
  row: ConnectionRow;
};

type ConnectionGroup = {
  connectionCount: number;
  key: string;
  rows: DisplayRow[];
  title: string;
};

const otherEnd = (row: ConnectionRow) =>
  row.direction === "outgoing"
    ? {
        blockId: row.connection.target.place.blockId,
        noteId: row.connection.target.writing.id,
      }
    : {
        blockId: row.connection.source.place.blockId,
        noteId: row.connection.source.writing.id,
      };

const canRemove = (row: ConnectionRow) =>
  row.direction === "outgoing" &&
  isLocalEndpoint(row.connection, row.connection.source) &&
  (connectionPath(row.connection).length > 0 ||
    Boolean(row.connection.referenceId && row.connection.source.place.blockId));

/** Rows can share one visible destination only when choosing or removing any
 * of them would do the same thing. Authored outgoing references stay separate
 * because each owns its own remove action; missing/local-title rows stay
 * separate because choosing them reveals a particular source inline. */
const canAggregate = (row: ConnectionRow) =>
  !(
    (row.direction === "outgoing" &&
      (row.connection.origin === "reference" ||
        row.connection.target.state === "missing")) ||
    (row.direction === "incoming" &&
      isLocalEndpoint(row.connection, row.connection.source) &&
      !row.connection.source.place.blockId)
  );

const incomingInlineOriginKey = (row: ConnectionRow) => {
  if (row.direction !== "incoming") return null;
  const { referencePath, sourceAnchor } = {
    referencePath: connectionPath(row.connection),
    sourceAnchor: connectionAnchor(row.connection),
  };
  if (referencePath.length > 0) return ["path", referencePath];
  if (isConnectionOriginAnchor(sourceAnchor)) return ["anchor", sourceAnchor];
  return null;
};

const rowText = (row: ConnectionRow) => {
  const { connection } = row;
  return incomingInlineOriginKey(row) && connection.label
    ? connection.label
    : row.otherText;
};

const groupRows = (
  rows: ConnectionRow[],
  editable: boolean,
): ConnectionGroup[] => {
  const groups = new Map<
    string,
    ConnectionGroup & { displayRows: Map<string, DisplayRow> }
  >();

  rows.forEach((row, index) => {
    const end = otherEnd(row);
    const key = crossesWritings(row.connection) ? `note:${end.noteId}` : "self";
    const title = crossesWritings(row.connection)
      ? (row.otherNoteTitle ?? LABELS.graphMissing)
      : LABELS.headingConnectionsThisNote;
    let group = groups.get(key);
    if (!group) {
      group = {
        connectionCount: 0,
        displayRows: new Map(),
        key,
        rows: [],
        title,
      };
      groups.set(key, group);
    } else if (
      group.title === LABELS.graphMissing &&
      title !== LABELS.graphMissing
    ) {
      group.title = title;
    }
    group.connectionCount += 1;

    const displayKey =
      canAggregate(row) && !(editable && canRemove(row))
        ? JSON.stringify([
            end.blockId,
            rowText(row),
            incomingInlineOriginKey(row),
          ])
        : `row:${index}`;
    const existing = group.displayRows.get(displayKey);
    if (existing) {
      existing.count += 1;
      existing[row.direction] = true;
      return;
    }
    const displayRow = {
      count: 1,
      incoming: row.direction === "incoming",
      key: displayKey,
      outgoing: row.direction === "outgoing",
      row,
    };
    group.displayRows.set(displayKey, displayRow);
    group.rows.push(displayRow);
  });

  return [...groups.values()].map((group) => ({
    connectionCount: group.connectionCount,
    key: group.key,
    rows: group.rows,
    title: group.title,
  }));
};

const ConnectionRow = ({
  displayRow,
  nested,
  onRemove,
  onSelect,
  showNoteTitle,
}: {
  displayRow: DisplayRow;
  nested: boolean;
  onRemove?: (row: ConnectionRow) => void;
  onSelect(row: ConnectionRow): void;
  showNoteTitle: boolean;
}) => {
  const { count, incoming, outgoing, row } = displayRow;
  // Title-level prose has no containing heading, but its exact inline origin
  // still makes it a prose door rather than a whole-note door.
  const wholeNote =
    otherEnd(row).blockId === null && incomingInlineOriginKey(row) === null;
  const text =
    wholeNote && nested ? LABELS.headingConnectionsWholeNote : rowText(row);
  const removable = onRemove && canRemove(row);

  return (
    <div className="group flex items-center gap-0.5">
      <button
        className={`flex min-w-0 flex-1 items-center gap-2 rounded-[7px] py-1.5 pr-2 text-left text-[12px] text-nl-ink transition hover:bg-nl-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection lg:text-[13px] ${
          nested ? "pl-3" : "pl-2"
        }`}
        data-connection-row=""
        onClick={() => onSelect(row)}
        type="button"
      >
        <span aria-hidden className="shrink-0 text-nl-connection-ink">
          {incoming && outgoing ? "↔" : outgoing ? "→" : "←"}
        </span>
        <span className="min-w-0 flex-1 truncate">{text}</span>
        {count > 1 ? (
          <span
            className="shrink-0 text-[10px] tabular-nums text-nl-ink-3 lg:text-[11px]"
            data-connection-multiplicity=""
          >
            ×{count}
          </span>
        ) : null}
        {showNoteTitle && row.otherNoteTitle && row.otherNoteTitle !== text ? (
          <NoteChip>{row.otherNoteTitle}</NoteChip>
        ) : null}
        <i
          aria-hidden
          className="fa-solid fa-arrow-up-right fa-xs shrink-0 text-nl-ink-3"
        />
      </button>
      {removable ? (
        <button
          aria-label="Remove connection"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-[11px] text-nl-ink-3 opacity-0 transition hover:bg-nl-hover hover:text-nl-danger focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
          onClick={() => onRemove(row)}
          type="button"
        >
          ✕
        </button>
      ) : null}
    </div>
  );
};

export const ConnectionsPopover = forwardRef<
  HTMLDivElement,
  {
    rows: ConnectionRow[];
    placement: PopoverPlacement;
    onSelect(row: ConnectionRow): void;
    onRemove?(row: ConnectionRow): void;
  }
>(({ rows, placement, onSelect, onRemove }, ref) => {
  const groups = groupRows(rows, Boolean(onRemove));

  return (
    <div
      aria-label={LABELS.headingConnectionsTitle}
      className="fixed z-50 flex max-h-[var(--heading-connections-max-height)] w-[19rem] max-w-[calc(100vw-24px)] max-lg:!left-1/2 max-lg:!-translate-x-1/2 flex-col gap-0.5 overflow-y-auto rounded-[10px] border border-nl-line nl-frost p-1 font-writing-ui shadow-nl-float"
      ref={ref}
      role="dialog"
      style={
        {
          ...placement,
          "--heading-connections-max-height": `${placement.maxHeight ?? 0}px`,
        } as CSSProperties
      }
    >
      {groups.map((group) =>
        group.rows.length === 1 ? (
          <ConnectionRow
            displayRow={group.rows[0]}
            key={group.key}
            nested={false}
            onRemove={onRemove}
            onSelect={onSelect}
            showNoteTitle
          />
        ) : (
          <div aria-label={group.title} key={group.key} role="group">
            <div className="flex items-center gap-2 px-2 pb-0.5 pt-1.5 text-[11px] font-medium text-nl-ink-3 lg:text-[12px]">
              <span className="min-w-0 flex-1 truncate">{group.title}</span>
              <span
                aria-hidden
                className="shrink-0 tabular-nums"
                data-connection-group-count=""
              >
                {group.connectionCount}
              </span>
            </div>
            <div className="ml-2 border-l border-nl-line-soft pl-1">
              {group.rows.map((displayRow) => (
                <ConnectionRow
                  displayRow={displayRow}
                  key={displayRow.key}
                  nested
                  onRemove={onRemove}
                  onSelect={onSelect}
                  showNoteTitle={false}
                />
              ))}
            </div>
          </div>
        ),
      )}
    </div>
  );
});

ConnectionsPopover.displayName = "ConnectionsPopover";
