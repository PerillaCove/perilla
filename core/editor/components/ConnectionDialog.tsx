import { useMemo, useState } from "react";
import { LABELS } from "@writing-system/host/user-facing-labels";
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
  standalone = false,
  editingCard = false,
  initialDestination,
  initialText,
  maxHeight,
  onCancel,
  onRemove,
  onSubmit,
}: {
  groups: WritingTargetGroup[];
  standalone?: boolean;
  editingCard?: boolean;
  initialDestination: ConnectionDestination | null;
  initialText: string;
  maxHeight?: number;
  onCancel(): void;
  onRemove?(): void;
  onSubmit(connection: ConnectionEdit): void;
}) => {
  const [card, setCard] = useState(editingCard);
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
          {standalone && (
            <label className="flex items-center gap-2 px-2 py-1 text-sm">
              <input
                type="checkbox"
                checked={card}
                onChange={(event) => setCard(event.target.checked)}
              />
              Show as card
            </label>
          )}
          <WritingTargetPicker
            groups={groups}
            onCancel={onCancel}
            onSelect={(target) =>
              onSubmit({
                referenceId,
                ...(card ? { card: true } : {}),
                targetNoteId: target.noteId,
                targetBlockId: target.blockId,
                text: text.trim() || target.text,
              })
            }
            selected={selected}
          />
          {internalDestination && !editingCard ? (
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
            {internalDestination && !editingCard ? (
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
            hidden={editingCard || card}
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
