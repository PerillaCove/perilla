import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AudioPlayIcon,
  AudioFrame,
  AudioWaveform,
  type AudioPlayerProps,
} from "./AudioPlayer";
import { audioTime } from "./audio-model";
import { audioLabel } from "./audio-presentation";
import { AudioIcon } from "./AudioIcon";
import { LABELS } from "@writing-system/host/user-facing-labels";

let active: HTMLAudioElement | null = null;

export default function AudioControls({
  node,
  src,
  resolveSource,
  anchor,
  anchorTarget,
  onAnchorActivate,
  editorHeading,
  editorActions,
}: AudioPlayerProps & { anchorTarget?: HTMLElement }) {
  const playerId = useId();
  const media = useRef<HTMLAudioElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const alive = useRef(false);
  const attempt = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(node.duration);
  const [volume, setVolume] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const compact = !expanded;
  useEffect(() => {
    alive.current = true;
    const audio = media.current!;
    const requests = attempt;
    return () => {
      alive.current = false;
      requests.current++;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (active === audio) active = null;
    };
  }, []);
  const pause = () => {
    attempt.current++;
    media.current!.pause();
    setPlaying(false);
    setLoading(false);
    if (active === media.current) active = null;
  };
  const close = () => {
    pause();
    setExpanded(false);
    trigger.current?.focus();
  };
  const play = async () => {
    const audio = media.current!;
    if (loading || !audio.paused) {
      pause();
      return;
    }
    const current = ++attempt.current;
    if (active && active !== audio) active.pause();
    active = audio;
    setFailed(false);
    setLoading(true);
    try {
      if (!audio.getAttribute("src") || failed) {
        const url = resolveSource
          ? (await resolveSource(node.assetId)).url
          : src;
        if (!alive.current || current !== attempt.current) return;
        if (active !== audio) {
          setLoading(false);
          return;
        }
        if (!url) throw new Error("Missing audio source");
        audio.src = url;
      }
      await audio.play();
      if (!alive.current || current !== attempt.current) return;
      setLoading(false);
    } catch {
      if (alive.current && current === attempt.current && active === audio) {
        setFailed(true);
        setPlaying(false);
        setLoading(false);
      }
    }
  };
  const seek = (next: number) => {
    if (!media.current?.getAttribute("src")) return;
    media.current.currentTime = next;
    setTime(next);
  };
  const frame = (
    <AudioFrame
      node={node}
      attached={Boolean(anchor)}
      id={playerId}
      compact={compact}
      heading={expanded ? editorHeading : undefined}
      loading={loading}
      close={
        <button
          type="button"
          className="audio-close"
          aria-label={LABELS.audio.close}
          disabled={compact}
          onClick={close}
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      }
      play={
        <button
          ref={anchor ? undefined : trigger}
          className="audio-play"
          type="button"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(true);
            void play();
          }}
          aria-label={
            compact
              ? audioLabel(node)
              : playing || loading
                ? LABELS.audio.pause
                : failed
                  ? LABELS.retry
                  : LABELS.audio.play
          }
        >
          {compact ? (
            <AudioIcon />
          ) : (
            <AudioPlayIcon paused={!playing && !loading} />
          )}
        </button>
      }
      waveform={
        <div className="audio-seek" aria-hidden={compact || undefined}>
          <AudioWaveform
            peaks={node.peaks}
            progress={Math.min(1, time / duration)}
          />
          <input
            type="range"
            min="0"
            max={duration}
            step="0.1"
            value={Math.min(time, duration)}
            onChange={(event) => seek(Number(event.target.value))}
            disabled={compact || !media.current?.getAttribute("src")}
            aria-label={LABELS.audio.seek}
            aria-valuetext={`${audioTime(time)} / ${audioTime(duration)}`}
          />
        </div>
      }
      time={
        <>
          {audioTime(time)}
          <span> / {audioTime(duration)}</span>
        </>
      }
      footer={
        <>
          {expanded ? editorActions : null}
          <span role="status">
            {failed ? LABELS.audio.failed : loading ? LABELS.audio.loading : ""}
          </span>
          <label className="audio-volume">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <path d="M11 5 6 9H3v6h3l5 4zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
            </svg>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              disabled={compact}
              aria-label={LABELS.audio.volume}
              onChange={(e) => {
                const next = Number(e.target.value);
                media.current!.volume = next;
                setVolume(next);
              }}
            />
          </label>
        </>
      }
    >
      <audio
        ref={media}
        preload="none"
        onPlay={() => {
          if (active && active !== media.current) active.pause();
          active = media.current;
          setPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
          setLoading(false);
        }}
        onPlaying={() => setLoading(false)}
        onWaiting={() => setLoading(true)}
        onStalled={() => {
          if (!media.current?.paused) setLoading(true);
        }}
        onTimeUpdate={() => setTime(media.current!.currentTime)}
        onDurationChange={() => {
          const next = media.current!.duration;
          if (Number.isFinite(next) && next > 0) setDuration(next);
        }}
        onEnded={() => {
          setPlaying(false);
          setLoading(false);
        }}
        onError={() => {
          setFailed(true);
          setPlaying(false);
          setLoading(false);
        }}
      />
    </AudioFrame>
  );
  return (
    <>
      {anchorTarget
        ? createPortal(
            <button
              ref={trigger}
              className="writing-audio-trigger"
              type="button"
              aria-label={expanded ? LABELS.audio.close : LABELS.audio.play}
              title={expanded ? LABELS.audio.close : LABELS.audio.play}
              aria-expanded={expanded}
              aria-controls={playerId}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (expanded) {
                  close();
                  return;
                }
                onAnchorActivate?.();
                setExpanded(true);
                void play();
              }}
            >
              <AudioIcon />
            </button>,
            anchorTarget,
          )
        : null}
      {frame}
    </>
  );
}
