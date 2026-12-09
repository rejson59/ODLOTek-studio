import { splitContinuousNarration } from './audioEngine';

/** Proposed cuts are estimates, unless the reader explicitly marked a transition. */
export function proposeTakeCuts(buffer: AudioBuffer, texts: readonly string[], markers: readonly number[]): number[] {
  const ranges = splitContinuousNarration(buffer, texts);
  if (!ranges.length) return [];
  const detectedStart = ranges[0].startSec;
  const detectedEnd = ranges[ranges.length - 1].endSec;
  // Very short/noisy takes may not have enough detected speech for even minimal clips.
  // Leave the full recording available for review instead of creating inverted cuts.
  const enough = detectedEnd - detectedStart > texts.length * 0.05;
  const start = enough ? detectedStart : 0;
  const end = enough ? detectedEnd : buffer.duration;
  if (end - start <= texts.length * 0.05) return [];
  const cuts = ranges.slice(0, -1).map((r, i) => enough ? r.endSec : start + (end - start) * (i + 1) / texts.length);
  // Markers are chronological and refer to the same transition indexes. Reject implausible
  // markers rather than producing zero-length clips or silently dropping speech.
  for (let i = 0; i < Math.min(markers.length, cuts.length); i++) {
    const marker = markers[i];
    const lower = i === 0 ? start : cuts[i - 1];
    const nextMarker = markers[i + 1];
    const upper = Number.isFinite(nextMarker) ? Math.min(end, nextMarker) : end;
    if (Number.isFinite(marker) && marker > lower + 0.05 && marker < upper - 0.05) cuts[i] = marker;
  }
  // Keep unmarked estimates ordered around any accepted markers.
  for (let i = 0; i < cuts.length; i++) {
    const lower = (i ? cuts[i - 1] : start) + 0.05;
    let upper = end - 0.05 * (cuts.length - i);
    for (let j = i + 1; j < Math.min(markers.length, cuts.length); j++) {
      if (markers[j] > lower && markers[j] < upper) { upper = markers[j] - 0.05 * (j - i); break; }
    }
    cuts[i] = Math.max(lower, Math.min(upper, cuts[i]));
  }
  return [start, ...cuts, end];
}

export function validTakeCuts(cuts: readonly number[], sceneCount: number): boolean {
  return cuts.length === sceneCount + 1 && cuts.every((v, i) => Number.isFinite(v) && v >= 0 && (!i || v - cuts[i - 1] >= 0.049));
}
