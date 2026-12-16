import { useEffect, useState } from "react";
import { LABELS } from "@writing-system/host/user-facing-labels";

const COPIED_DURATION_MS = 1600;

/** The shared live-surface affordance for copying a heading's public URL. */
export const HeadingLinkButton = ({ href }: { href: string }) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(
      () => setCopied(false),
      COPIED_DURATION_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
    } catch {
      // Clipboard access can be denied by the browser. Leave the control in
      // its ready state instead of claiming a copy that did not happen.
    }
  };

  return (
    <button
      aria-label={copied ? LABELS.headingLinkCopied : LABELS.copyHeadingLink}
      className="writing-heading-link-button"
      data-copied={copied ? "" : undefined}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void copy();
      }}
      onMouseDown={(event) => event.preventDefault()}
      title={copied ? LABELS.headingLinkCopied : LABELS.copyHeadingLink}
      type="button"
    >
      <span
        aria-hidden="true"
        className={`fa-solid ${copied ? "fa-check" : "fa-link"}`}
      />
    </button>
  );
};
