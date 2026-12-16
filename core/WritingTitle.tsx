import type { ReactNode, Ref } from "react";
import { LABELS } from "@writing-system/host/user-facing-labels";

export function WritingTitle({
  title,
  id,
  onChange,
  onOpenConnections,
  markerRef,
  audioTrigger,
}: {
  title: string;
  audioTrigger?: ReactNode;
  id?: string;
  onChange?: (title: string) => void;
  onOpenConnections?: (anchor: HTMLButtonElement) => void;
  markerRef?: Ref<HTMLButtonElement>;
}) {
  const marker = onOpenConnections ? (
    <span className="writing-connection-slot">
      <button
        aria-label={LABELS.headingConnectionsAria}
        className="writing-connection-marker shrink-0"
        onClick={(event) => onOpenConnections(event.currentTarget)}
        ref={markerRef}
        type="button"
      />
    </span>
  ) : null;

  if (!onChange) {
    return title.trim() ? (
      <h1 className="writing-title" id={id}>
        {title}
        {audioTrigger || marker ? (
          <span className="writing-title-actions">
            {audioTrigger}
            {marker}
          </span>
        ) : null}
      </h1>
    ) : null;
  }

  return (
    <div className="writing-title-field min-w-0">
      <div className="writing-title-mirror">
        <span aria-hidden="true">{title || LABELS.untitled}</span>
        <span className="writing-title-actions">
          {audioTrigger}
          {marker}
        </span>
      </div>
      <textarea
        data-writing-title=""
        aria-label="Title"
        className="bg-transparent text-nl-ink outline-none placeholder:text-nl-ink-3"
        rows={1}
        maxLength={160}
        value={title}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing)
            event.preventDefault();
        }}
        onChange={(event) =>
          onChange(event.target.value.replace(/[\r\n]+/g, " "))
        }
        placeholder={LABELS.untitled}
      />
    </div>
  );
}
