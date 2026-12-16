import { useEffect, useRef, type ReactNode } from "react";
import { LABELS } from "@writing-system/host/user-facing-labels";

export const InsertionChoice = ({
  autoFocus,
  disabled,
  description,
  preview,
  label,
  onClick,
}: {
  autoFocus?: boolean;
  disabled?: boolean;
  description: string;
  preview: ReactNode;
  label: string;
  onClick(): void;
}) => {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Native autoFocus blurs Slate while React is still replacing its DOM refs.
    if (autoFocus) button.current?.focus();
  }, [autoFocus]);
  return (
    <button
      ref={button}
      disabled={disabled}
      className="flex w-full items-center gap-3 rounded-[9px] border border-transparent p-2 text-left transition enabled:hover:border-nl-line enabled:hover:bg-nl-hover disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent"
      onClick={onClick}
      type="button"
    >
      {preview}
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-nl-ink">
          {label}
        </span>
        <span className="mt-0.5 block text-[11.5px] leading-snug text-nl-ink-3">
          {description}
        </span>
      </span>
    </button>
  );
};

export const InsertionChooser = ({
  title,
  closeLabel,
  onClose,
  onBack,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose(): void;
  onBack?(): void;
  children: ReactNode;
}) => (
  <div className="p-1.5">
    <div className="mb-1 flex h-[30px] items-center justify-between px-1">
      <div className="flex items-center gap-1">
        {onBack ? (
          <button
            aria-label={LABELS.mediaBack}
            className="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent"
            onClick={onBack}
            type="button"
          >
            <span aria-hidden="true">‹</span>
          </button>
        ) : null}
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-nl-ink-3">
          {title}
        </span>
      </div>
      <button
        aria-label={closeLabel}
        className="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent"
        onClick={onClose}
        type="button"
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
    <div className="grid gap-1">{children}</div>
  </div>
);
