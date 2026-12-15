import { expect, it } from "vitest";
import { audioPeaks } from "../audio-analysis";

it("keeps audible peaks across opposite-phase stereo channels and quiet passages", () => {
  const left = new Float32Array(1024),
    right = new Float32Array(1024);
  left[8] = 0.8;
  right[8] = -0.8;
  right[600] = -0.4;
  const peaks = audioPeaks([left, right]);
  expect(peaks).toHaveLength(256);
  expect(peaks[2]).toBe(255);
  expect(peaks[150]).toBe(128);
  expect(peaks.filter((value) => value > 0)).toHaveLength(2);
});

it("represents silence with finite zeroes instead of amplifying noise or dividing by zero", () => {
  expect(audioPeaks([new Float32Array(1024)])).toEqual(Array(256).fill(0));
});
