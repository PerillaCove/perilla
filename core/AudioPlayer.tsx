import { lazy, Suspense, useMemo, type ReactNode } from "react";
import type { AudioElement } from "./editor/writing-types";
import { AudioIcon } from "./AudioIcon";
import { type AudioAnchor, audioLabel } from "./audio-presentation";
import { useAudioAttachmentTarget } from "./AudioAttachment";
import { EmbedBoundary } from "./components/EmbedBoundary";
import "@writing-system/host/audio.css";

const AudioControls = import.meta.env.SSR
  ? null
  : lazy(() => import("./AudioControls"));
export type AudioPlayerProps = {
  node: AudioElement;
  src?: string;
  resolveSource?: (id: string) => Promise<{ url: string }>;
  interactive?: boolean;
  anchor?: AudioAnchor;
  onAnchorActivate?: () => void;
  editorHeading?: ReactNode;
  editorActions?: ReactNode;
};

export function AudioWaveform({
  peaks,
  progress = 0,
}: {
  peaks: number[];
  progress?: number;
}) {
  const path = useMemo(
    () =>
      Array.from({ length: 128 }, (_, i) => {
        const height = Math.max(
          1,
          (Math.max(peaks[i * 2] ?? 0, peaks[i * 2 + 1] ?? 0) / 255) * 27,
        );
        return `M${i * 4 + 2} ${Math.round(32 - height)}v${Math.round(height * 2)}`;
      }).join(""),
    [peaks],
  );
  return (
    <span className="audio-waveform" aria-hidden="true">
      <svg viewBox="0 0 512 64" preserveAspectRatio="none">
        <path d={path} />
      </svg>
      <svg
        className="audio-waveform-played"
        viewBox="0 0 512 64"
        preserveAspectRatio="none"
        style={{ clipPath: `inset(0 ${100 - progress * 100}% 0 0)` }}
      >
        <path d={path} />
      </svg>
    </span>
  );
}

export function AudioPlayIcon({ paused = true }: { paused?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="currentColor"
    >
      <path d={paused ? "M8 5v14l11-7z" : "M6 5h4v14H6zm8 0h4v14h-4z"} />
    </svg>
  );
}

export function AudioFrame({
  node,
  id,
  attached,
  compact,
  loading,
  play,
  waveform,
  time,
  footer,
  close,
  heading,
  children,
}: {
  node: AudioElement;
  id?: string;
  attached?: boolean;
  compact: boolean;
  loading?: boolean;
  play: ReactNode;
  waveform?: ReactNode;
  time?: ReactNode;
  footer?: ReactNode;
  close?: ReactNode;
  heading?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      id={id}
      className="audio-player"
      data-attached={attached || undefined}
      data-compact={compact || undefined}
      data-loading={loading || undefined}
    >
      <div className="audio-heading">
        {heading ?? (
          <strong title={audioLabel(node)}>{audioLabel(node)}</strong>
        )}
      </div>
      {close}
      {play}
      {waveform}
      <span className="audio-time" aria-hidden={compact || undefined}>
        {time}
      </span>
      <div className="audio-footer" aria-hidden={compact || undefined}>
        {footer}
      </div>
      {children}
    </div>
  );
}

export function AudioSurface({ node, src, anchor }: AudioPlayerProps) {
  if (anchor) return null;
  return (
    <AudioFrame
      node={node}
      compact
      play={
        <a className="audio-play" href={src} aria-label={audioLabel(node)}>
          <AudioIcon />
        </a>
      }
    />
  );
}

export function AudioPlayer(props: AudioPlayerProps) {
  const anchorTarget = useAudioAttachmentTarget(props.anchor);
  const fallback = <AudioSurface {...props} />;
  return props.interactive && AudioControls ? (
    <EmbedBoundary fallback={fallback} key={props.node.assetId}>
      <Suspense fallback={fallback}>
        <AudioControls {...props} anchorTarget={anchorTarget} />
      </Suspense>
    </EmbedBoundary>
  ) : (
    fallback
  );
}
