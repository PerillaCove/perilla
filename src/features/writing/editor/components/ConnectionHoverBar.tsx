/** The compact edit/remove handle shared by authored and web connections. */

import type { RefObject } from "react";
import { connectionPointerCanHover } from "../connection-pointer";
import type { PopoverPlacement } from "../popover-placement";

export const webAddressDisplay = (url: string): string => {
  try {
    const parsed = new URL(url);
    const host = parsed.host.replace(/^www\./, "");
    const rest = `${parsed.pathname}${parsed.search}${parsed.hash}`.replace(
      /\/$/,
      "",
    );
    return `${host}${rest}`;
  } catch {
    return url;
  }
};

export const ConnectionHoverBar = ({
  destination,
  href,
  placement,
  onNavigate,
  onEdit,
  onRemove,
  onPointerEnter,
  onPointerLeave,
  panelRef,
}: {
  destination: string;
  href?: string;
  placement: PopoverPlacement;
  onNavigate?(): void;
  onEdit(): void;
  onRemove(): void;
  onPointerEnter(): void;
  onPointerLeave(): void;
  panelRef: RefObject<HTMLDivElement>;
}) => (
  <div
    className="absolute z-50 flex max-w-[min(calc(100%-24px),24rem)] items-center gap-1 rounded-[10px] border border-nl-line bg-nl-panel py-1 pl-2.5 pr-1 font-writing-ui shadow-nl-float"
    onPointerEnter={onPointerEnter}
    onPointerLeave={(event) => {
      if (connectionPointerCanHover(event.pointerType)) onPointerLeave();
    }}
    ref={panelRef}
    style={placement}
  >
    {href ? (
      <a
        className="min-w-0 flex-1 truncate text-[12px] text-nl-accent-ink transition hover:text-nl-accent"
        href={href}
        rel="noreferrer"
        target="_blank"
        title={href}
      >
        {destination}
      </a>
    ) : (
      <button
        data-connection-follow=""
        className="min-w-0 flex-1 truncate text-left text-[12px] text-nl-connection-ink transition hover:text-nl-connection focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-connection"
        onClick={onNavigate}
        title={destination}
        type="button"
      >
        {destination}
      </button>
    )}
    <button
      className="h-[26px] shrink-0 rounded-[7px] px-2 text-[12px] font-medium text-nl-ink-2 transition hover:bg-nl-hover hover:text-nl-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent"
      onClick={onEdit}
      type="button"
    >
      Edit
    </button>
    <button
      aria-label="Remove connection"
      className="h-[26px] w-[26px] shrink-0 rounded-[7px] text-[12px] font-semibold text-nl-ink-3 transition hover:bg-nl-hover hover:text-nl-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nl-accent"
      onClick={onRemove}
      title="Remove the connection; the words stay"
      type="button"
    >
      ✕
    </button>
  </div>
);
