import type { SceneMotion } from '../types/studio';

/** Offsets and scale for the main character. Existing scenes omit motion and retain their original rendering. */
export function getSceneMotion(motion: SceneMotion | undefined, time: number, duration: number, playing: boolean) {
  if (!motion || !playing) return { x: 0, scale: 1 };
  // Keep entry/exit separate even for very short scenes.
  const windowSec = Math.min(0.7, Math.max(0.1, duration / 2));
  const ease = (n: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, n)), 3);
  const entry = 1 - ease(time / windowSec);
  const exit = ease((time - (duration - windowSec)) / windowSec);
  let x = 0;
  let scale = 1;
  if (motion.enter === 'left') x -= entry * 1.1;
  if (motion.enter === 'right') x += entry * 1.1;
  if (motion.exit === 'left') x -= exit * 1.1;
  if (motion.exit === 'right') x += exit * 1.1;
  if (motion.enter === 'pop') scale *= Math.max(0.001, 1 - entry);
  if (motion.exit === 'pop') scale *= Math.max(0.001, 1 - exit);
  return { x, scale };
}
