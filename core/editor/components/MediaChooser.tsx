import { useState } from "react";
import { LABELS } from "@writing-system/host/user-facing-labels";
import { AudioIcon } from "../../AudioIcon";
import { InsertionChoice, InsertionChooser } from "./InsertionChooser";

type ChoiceKind = "cover" | "inline" | "carousel" | "combine" | "audio";

const ChoicePreview = ({ kind }: { kind: ChoiceKind }) => (
  <span
    aria-hidden="true"
    className="relative flex h-10 w-12 shrink-0 items-center justify-center rounded-[7px] bg-nl-bg"
  >
    {kind === "audio" ? <AudioIcon /> : null}
    {kind === "cover" ? (
      <span className="h-6 w-9 rounded-[5px] border border-nl-ink-3 bg-nl-panel" />
    ) : null}
    {kind === "inline" ? (
      <span className="h-7 w-6 rounded-[5px] border border-nl-ink-3 bg-nl-panel" />
    ) : null}
    {kind === "carousel" || kind === "combine" ? (
      <>
        <span className="absolute left-1.5 h-7 w-6 rounded-[5px] border border-nl-line bg-nl-panel" />
        <span className="absolute right-1.5 h-7 w-6 rounded-[5px] border border-nl-ink-3 bg-nl-panel shadow-nl" />
      </>
    ) : null}
  </span>
);

const Choice = ({
  autoFocus,
  disabled,
  description,
  kind,
  label,
  onClick,
}: {
  autoFocus?: boolean;
  disabled?: boolean;
  description: string;
  kind: ChoiceKind;
  label: string;
  onClick(): void;
}) => (
  <InsertionChoice
    autoFocus={autoFocus}
    disabled={disabled}
    onClick={onClick}
    label={label}
    description={description}
    preview={<ChoicePreview kind={kind} />}
  />
);

export const MediaChooser = ({
  canCombine,
  hasCover,
  onCarousel,
  onClose,
  onCombine,
  onCover,
  onInline,
  onAudio,
}: {
  canCombine: boolean;
  hasCover: boolean;
  onCarousel(): void;
  onClose(): void;
  onCombine(): void;
  onCover(): void;
  onInline(): void;
  onAudio?(): void;
}) => {
  const [stage, setStage] = useState<"media" | "placement" | "inline">("media");
  return (
    <InsertionChooser
      key={stage}
      title={
        stage === "media"
          ? LABELS.mediaChooser
          : stage === "placement"
            ? LABELS.mediaImage
            : LABELS.mediaInline
      }
      closeLabel={LABELS.mediaCloseChooser}
      onClose={onClose}
      onBack={
        stage !== "media"
          ? () => setStage(stage === "inline" ? "placement" : "media")
          : undefined
      }
    >
      {stage === "media" ? (
        <>
          <Choice
            autoFocus
            kind="cover"
            label={LABELS.mediaImage}
            description={LABELS.mediaImageDescription}
            onClick={() => setStage("placement")}
          />
          <Choice
            kind="audio"
            label={LABELS.audio.name}
            description={
              onAudio ? LABELS.audio.description : LABELS.audio.comingSoon
            }
            disabled={!onAudio}
            onClick={() => onAudio?.()}
          />
        </>
      ) : stage === "placement" ? (
        <>
          <Choice
            autoFocus
            description={LABELS.mediaCoverDescription}
            kind="cover"
            label={hasCover ? LABELS.mediaReplaceCover : LABELS.mediaCover}
            onClick={onCover}
          />
          <Choice
            description={LABELS.mediaInlineDescription}
            kind="inline"
            label={LABELS.mediaInline}
            onClick={() => setStage("inline")}
          />
        </>
      ) : (
        <>
          <Choice
            autoFocus
            description={LABELS.mediaSingleDescription}
            kind="inline"
            label={LABELS.mediaSingle}
            onClick={onInline}
          />
          <Choice
            description={LABELS.mediaCarouselDescription}
            kind="carousel"
            label={LABELS.mediaCarousel}
            onClick={onCarousel}
          />
          {canCombine ? (
            <Choice
              description={LABELS.mediaCombineImagesDescription}
              kind="combine"
              label={LABELS.mediaCombineImages}
              onClick={onCombine}
            />
          ) : null}
        </>
      )}
    </InsertionChooser>
  );
};
