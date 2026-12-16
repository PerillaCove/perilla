import type { AudioElement } from "./editor/writing-types";

export const AUDIO_PEAK_COUNT = 256;

export function normalizeAudio(
  node: Record<string, unknown>,
): AudioElement | null {
  if (
    typeof node.assetId !== "string" ||
    !node.assetId.trim() ||
    typeof node.duration !== "number" ||
    !Number.isFinite(node.duration) ||
    node.duration <= 0 ||
    !Array.isArray(node.peaks) ||
    node.peaks.length !== AUDIO_PEAK_COUNT ||
    !node.peaks.every((p) => Number.isInteger(p) && p >= 0 && p <= 255)
  )
    return null;
  return {
    type: "audio",
    assetId: node.assetId.trim(),
    duration: node.duration,
    peaks: [...node.peaks],
    ...(typeof node.title === "string"
      ? { title: node.title.slice(0, 240) }
      : {}),
    children: [{ text: "" }],
  };
}

export function audioTime(seconds: number): string {
  const time = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(time / 3600);
  return `${hours ? `${hours}:` : ""}${hours ? String(Math.floor(time / 60) % 60).padStart(2, "0") : Math.floor(time / 60)}:${String(time % 60).padStart(2, "0")}`;
}
