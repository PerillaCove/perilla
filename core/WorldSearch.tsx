import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { READER_SEARCH_QUERY_LIMIT } from "@writing-system/host/search";
import { useMediaQuery } from "./lib/use-media-query";

export function WorldSearch({
  value = "",
  alwaysExpanded = false,
  onChange,
  onFocus,
  children,
}: {
  value?: string;
  alwaysExpanded?: boolean;
  onChange?(value: string): void;
  onFocus?(): void;
  children?: ReactNode;
}) {
  const [engaged, setEngaged] = useState(false);
  const mobile = useMediaQuery("(max-width: 40rem)");
  const expanded = alwaysExpanded || mobile || engaged || Boolean(value);
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  useEffect(() => {
    if (engaged) input.current?.focus({ preventScroll: true });
  }, [engaged]);

  return (
    <div className="world-tools">
      <div
        className="world-search"
        data-expanded={expanded}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setEngaged(false);
        }}
      >
        <button
          ref={button}
          type="button"
          aria-label="Search islands"
          aria-expanded={alwaysExpanded ? undefined : expanded}
          aria-controls={inputId}
          disabled={!onChange}
          onClick={() => {
            setEngaged(true);
            if (expanded) input.current?.focus({ preventScroll: true });
          }}
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          >
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m15.5 15.5 5 5" />
          </svg>
        </button>
        <input
          ref={input}
          id={inputId}
          type="search"
          aria-label="Search islands by title or text"
          aria-hidden={!expanded}
          tabIndex={expanded ? 0 : -1}
          placeholder="Search the islands…"
          value={value}
          disabled={!onChange}
          maxLength={READER_SEARCH_QUERY_LIMIT}
          onFocus={() => {
            setEngaged(true);
            onFocus?.();
          }}
          onChange={(event) => onChange?.(event.target.value)}
          onKeyDown={(event) => {
            if (alwaysExpanded || event.key !== "Escape" || value) return;
            event.preventDefault();
            setEngaged(false);
            button.current?.focus({ preventScroll: true });
          }}
        />
      </div>
      {expanded ? children : null}
    </div>
  );
}
