import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { type AudioAnchor } from "./audio-presentation";
import { AudioIcon } from "./AudioIcon";
import { LABELS } from "@writing-system/host/user-facing-labels";

const AudioAttachmentContext = createContext<{
  anchors: ReadonlyMap<unknown, AudioAnchor>;
  targets: ReadonlyMap<AudioAnchor, HTMLElement>;
  register(id: AudioAnchor, target: HTMLElement | null): void;
}>({ anchors: new Map(), targets: new Map(), register: () => {} });

export function AudioAttachmentProvider({
  children,
  anchors,
}: {
  children: ReactNode;
  anchors: ReadonlyMap<unknown, AudioAnchor>;
}) {
  const [targets, setTargets] = useState<ReadonlyMap<AudioAnchor, HTMLElement>>(
    new Map(),
  );
  const register = useCallback(
    (id: AudioAnchor, target: HTMLElement | null) => {
      setTargets((current) => {
        if (current.get(id) === (target ?? undefined)) return current;
        const next = new Map(current);
        if (target) next.set(id, target);
        else next.delete(id);
        return next;
      });
    },
    [],
  );
  return (
    <AudioAttachmentContext.Provider value={{ anchors, targets, register }}>
      {children}
    </AudioAttachmentContext.Provider>
  );
}

export const useAudioAnchor = (node: { type: string; id?: unknown }) => {
  const { anchors } = useContext(AudioAttachmentContext);
  return anchors.get(node.id ?? node);
};

export const useAudioAttachmentTarget = (id?: AudioAnchor) =>
  useContext(AudioAttachmentContext).targets.get(id ?? "");

export function AudioAttachmentSlot({
  id,
  src,
}: {
  id: AudioAnchor;
  src?: string;
}) {
  const { register } = useContext(AudioAttachmentContext);
  const ref = useCallback(
    (target: HTMLSpanElement | null) => register(id, target),
    [id, register],
  );
  return (
    <span
      className="writing-audio-trigger-slot"
      contentEditable={false}
      ref={ref}
    >
      {/* The static link remains usable until the player supplies its button. */}
      <a
        className="writing-audio-trigger"
        href={src}
        aria-label={LABELS.audio.play}
        title={LABELS.audio.play}
      >
        <AudioIcon />
      </a>
    </span>
  );
}
