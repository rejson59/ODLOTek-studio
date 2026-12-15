/** Rational timestamps avoid accumulating rounded-frame error on long exports. */
export function exportFrameClock(frame: number, fps: number) {
  const timestamp = Math.round(frame * 1_000_000 / fps);
  return {timestamp, duration: Math.round((frame + 1) * 1_000_000 / fps) - timestamp};
}
/** Cooling is explicit; balanced batches spend less time asleep without dropping frames. */
export function exportFrameRest(mode: 'quiet' | 'balanced' | 'turbo', frame: number, workMs: number) {
  if (mode === 'quiet') return Math.min(22, Math.max(5, Math.round(workMs * 1.05)));
  if (mode === 'balanced' && (frame + 1) % 8 === 0) return Math.min(8, Math.max(2, Math.round(workMs * .2)));
  return 0;
}
