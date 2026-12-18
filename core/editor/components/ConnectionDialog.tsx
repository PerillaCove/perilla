import { useMemo, useState } from "react";
import { LABELS } from "@perilla/host/user-facing-labels";
import type { ConnectionEdit } from "../connection-edits";
import type { ConnectionDestination } from "../connection-rules";
import { normalizeExternalUrl } from "../url-validation";
import { createBlockId } from "../writing-document";
import {
  filterWritingTargetGroups,
  WritingTargetPicker,
  type WritingTarget,
  type WritingTargetGroup,
} from "./WritingTargetPicker";

const presentations = {
  inline: ["link"],
  caret: ["link", "excerpt"],
  empty: ["link", "card", "excerpt"],
  excerpt: ["excerpt"],
  editCard: ["card", "excerpt"],
  editExcerpt: ["excerpt", "card"],
} as const;
export type ConnectionDialogMode = keyof typeof presentations;

const targetFor = (
  groups: WritingTargetGroup[],
  destination: ConnectionDestination | null,
): WritingTarget | null => {
  if (destination?.kind !== "internal") return null;
  return (
    filterWritingTargetGroups(groups, "")
      .flatMap((group) => group.targets)
      .find(
        (target) =>
          target.noteId === destination.targetNoteId &&
          target.blockId === destination.targetBlockId,
      ) ?? null
  );
};

export const ConnectionDialog = ({
  groups,
  mode = "inline",
  initialDestination,
  initialText,
  maxHeight,
  onCancel,
  onRemove,
  onSubmit,
}: {
  groups: WritingTargetGroup[];
  mode?: ConnectionDialogMode;
  initialDestination: ConnectionDestination | null;
  initialText: string;
  maxHeight?: number;
  onCancel(): void;
  onRemove?(): void;
  onSubmit(connection: ConnectionEdit): void;
}) => {
  const choices = presentations[mode];
  const [presentation, setPresentation] = useState<(typeof choices)[number]>(
    choices[0],
  );
  const excerpt = presentation === "excerpt";
  const targets = excerpt
    ? groups
        .filter((group) => group.includeNote)
        .map((group) => ({ ...group, includeNote: false }))
    : groups;
  const [outsideWorld, setOutsideWorld] = useState(
    initialDestination?.kind === "external",
  );
  const [url, setUrl] = useState(
    initialDestination?.kind === "external" ? initialDestination.url : "",
  );
  const [text, setText] = useState(initialText);
  const selected = targetFor(groups, initialDestination);
  const referenceId = useMemo(
    () =>
      initialDestination?.kind === "internal"
        ? initialDestination.referenceId
        : createBlockId(),
    [initialDestination],
  );
  const normalizedUrl = normalizeExternalUrl(url);
  const invalid = url.trim().length > 0 && !normalizedUrl;
  const internalDestination =
    initialDestination?.kind === "internal" ? initialDestination : null;

  const attachWebAddress = () => {
    if (!normalizedUrl) return;
    onSubmit({ url: normalizedUrl, text });
  };

  const updateInternalConnection = () => {
    const nextText = text.trim();
    if (!internalDestination || !nextText) return;
    onSubmit({
      referenceId: internalDestination.referenceId,
      targetNoteId: internalDestination.targetNoteId,
      targetBlockId: internalDestination.targetBlockId,
      text: nextText,
    });
  };

  return (
    <div
      aria-label={LABELS.connect}
      className="flex min-h-0 w-80 max-w-[calc(100vw-24px)] flex-col overflow-y-auto rounded-[10px] border border-nl-line bg-nl-panel p-2 font-writing-ui text-nl-ink shadow-nl-float"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onCancel();
        }
        if (outsideWorld && event.key === "Enter") {
          event.preventDefault();
          attachWebAddress();
        }
      }}
      role="dialog"
      style={maxHeight === undefined ? undefined : { maxHeight }}
    >
      {outsideWorld ? (
        <div className="min-h-0 overflow-y-auto motion-safe:animate-note-enter">
          <button
            className="mb-2 inline-flex h-[30px] items-center gap-1.5 rounded-[7px] px-2 text-[12px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink"
            onClick={() => setOutsideWorld(false)}
            type="button"
          >
            <span aria-hidden="true">←</span>
            {LABELS.connectBackToWorld}
          </button>
          <input
            autoFocus
            className="mb-1.5 w-full rounded-[9px] border border-nl-line bg-nl-bg px-2.5 py-1.5 text-[13px] text-nl-ink outline-none placeholder:text-nl-ink-3 focus:border-nl-accent focus:ring-2 focus:ring-nl-accent"
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://"
            value={url}
          />
          <input
            className="mb-1.5 w-full rounded-[9px] border border-nl-line bg-nl-bg px-2.5 py-1.5 text-[13px] text-nl-ink outline-none placeholder:text-nl-ink-3 focus:border-nl-accent focus:ring-2 focus:ring-nl-accent"
            onChange={(event) => setText(event.target.value)}
            placeholder="Link text"
            value={text}
          />
          {invalid ? (
            <p className="mb-1.5 px-0.5 text-[11px] text-nl-danger">
              Only http and https links are supported.
            </p>
          ) : null}
          <div className="flex items-center justify-end gap-2 pt-0.5">
            {onRemove ? (
              <button
                className="mr-auto h-[30px] whitespace-nowrap rounded-[7px] px-2.5 text-[12.5px] font-medium text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-danger"
                onClick={onRemove}
                type="button"
              >
                {LABELS.connectRemove}
              </button>
            ) : null}
            <button
              className="h-[30px] whitespace-nowrap rounded-[7px] px-2.5 text-[12.5px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink"
              onClick={onCancel}
              type="button"
            >
              {LABELS.connectCancel}
            </button>
            <button
              className="nl-primary-cta h-[30px] whitespace-nowrap rounded-[7px] px-3 text-[12.5px] font-semibold transition active:translate-y-px disabled:opacity-50"
              disabled={!normalizedUrl}
              onClick={attachWebAddress}
              type="button"
            >
              {LABELS.connectAttachWeb}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col motion-safe:animate-note-enter">
          {choices.length > 1 && (
            <div
              role="group"
              aria-label="Insert as"
              className="mb-2 flex shrink-0 gap-1 rounded-lg bg-nl-bg p-1"
            >
              {choices.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  aria-pressed={presentation === choice}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium capitalize transition focus-visible:ring-2 focus-visible:ring-nl-connection ${presentation === choice ? "bg-nl-connection-soft text-nl-connection-ink" : "text-nl-ink-2 hover:bg-nl-hover"}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setPresentation(choice)}
                >
                  {choice}
                </button>
              ))}
            </div>
          )}
          <WritingTargetPicker
            groups={targets}
            headingsOnly={excerpt}
            onCancel={onCancel}
            onSelect={(target) =>
              onSubmit({
                referenceId,
                ...(presentation !== "link" ? { presentation } : {}),
                targetNoteId: target.noteId,
                targetBlockId: target.blockId,
                text: text.trim() || target.text,
              })
            }
            selected={selected}
          />
          {internalDestination && presentation === "link" ? (
            <div className="mt-2 shrink-0">
              <input
                aria-label={LABELS.connectText}
                className="w-full rounded-[9px] border border-nl-line bg-nl-bg px-2.5 py-1.5 text-[13px] text-nl-ink outline-none placeholder:text-nl-ink-3 focus:border-nl-connection focus:ring-2 focus:ring-nl-connection"
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  updateInternalConnection();
                }}
                placeholder={LABELS.connectText}
                value={text}
              />
            </div>
          ) : null}
          <div className="mt-1.5 flex shrink-0 items-center justify-end gap-2">
            {onRemove ? (
              <button
                className="mr-auto h-[30px] whitespace-nowrap rounded-[7px] px-2.5 text-[12.5px] font-medium text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-danger"
                onClick={onRemove}
                type="button"
              >
                {LABELS.connectRemove}
              </button>
            ) : null}
            <button
              className="h-[30px] whitespace-nowrap rounded-[7px] px-2.5 text-[12.5px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink"
              onClick={onCancel}
              type="button"
            >
              {LABELS.connectCancel}
            </button>
            {internalDestination && presentation === "link" ? (
              <button
                className="nl-primary-cta h-[30px] whitespace-nowrap rounded-[7px] px-3 text-[12.5px] font-semibold transition active:translate-y-px disabled:opacity-50"
                disabled={!text.trim()}
                onClick={updateInternalConnection}
                type="button"
              >
                {LABELS.connectUpdate}
              </button>
            ) : null}
          </div>
          <div
            hidden={presentation !== "link"}
            className="mt-1.5 shrink-0 border-t border-nl-line-soft pt-1"
          >
            <button
              className="flex w-full items-center justify-between rounded-[7px] px-2 py-1.5 text-left text-[11px] font-medium text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent"
              onClick={() => setOutsideWorld(true)}
              type="button"
            >
              {LABELS.connectOutsideWorld}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
