import { AUDIO_PEAK_COUNT } from "../audio-model";
import { LABELS } from "@writing-system/host/user-facing-labels";

export function audioPeaks(channels: Float32Array[]): number[] {
  const length = channels[0]?.length ?? 0;
  const peaks = Array.from({ length: AUDIO_PEAK_COUNT }, (_, bin) => {
    const start = Math.floor((bin * length) / AUDIO_PEAK_COUNT);
    const end = Math.max(
      start + 1,
      Math.floor(((bin + 1) * length) / AUDIO_PEAK_COUNT),
    );
    let peak = 0;
    for (const channel of channels)
      for (let i = start; i < Math.min(end, channel.length); i++)
        peak = Math.max(peak, Math.abs(channel[i]));
    return peak;
  });
  const maximum = Math.max(...peaks);
  return peaks.map((peak) =>
    maximum ? Math.round((peak / maximum) * 255) : 0,
  );
}

/** Only the selected local file is decoded, once. This module never enters the reader. */
export async function analyzeAudio(file: File) {
  try {
    const context = new OfflineAudioContext(1, 1, 8000);
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    if (!Number.isFinite(buffer.duration) || buffer.duration <= 0)
      throw new Error();
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i),
    );
    return { duration: buffer.duration, peaks: audioPeaks(channels) };
  } catch {
    throw new Error(LABELS.audio.undecodable);
  }
}
