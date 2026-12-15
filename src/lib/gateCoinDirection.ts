import type { Scene } from '../types/studio';
export const GATE_CALL = 'krakow-21-brama';
export const COIN_THROW = 'krakow-22-pieciozlotowka';
export const COIN_FINAL = 'krakow-23-final';
export const COIN_TOUCH = .64;
export const COIN_GULP = .78;
export const COIN_RELEASE = .16;
export function coinProgress(time: number, duration: number) { return Math.max(0, Math.min(1, time / Math.max(.4, duration))); }
export function isCoinChoking(sceneId: string, characterId: string, progress: number) {
  return (sceneId === COIN_THROW && characterId === 'krakow-andrzej' && progress >= COIN_GULP)
    || (sceneId === COIN_FINAL && characterId === 'krakow-andrzej-zastepca');
}
export function directGateCoinScene(scene: Scene, time: number, duration: number): Scene {
  if (![GATE_CALL, COIN_THROW, COIN_FINAL].includes(scene.id)) return scene;
  const p = coinProgress(time, duration);
  return { ...scene, ...(scene.id === GATE_CALL || scene.id === COIN_THROW ? {camera: 'static' as const} : {}), extras: scene.extras.map(ex => {
    if (isCoinChoking(scene.id, ex.characterId, p)) return {...ex, emotion: 'panic', armPose: 'hold', motion: 'none'};
    if (ex.characterId === 'krakow-andrzej' && scene.id !== COIN_FINAL) return {...ex, emotion: scene.id === COIN_THROW ? 'shock' : 'serious', armPose: 'rest', motion: 'none', keys: ex.keys?.map(key => ({...key, rotation: 0}))};
    if (ex.characterId === 'krakow-lebron-habit' && scene.id === COIN_THROW) return {...ex, armPose: 'hold'};
    return ex;
  }) };
}

/** The surprise starts when the coin is shown, not just before impact. */
export function coinSurpriseMouth(sceneId: string, characterId: string, progress: number): number | undefined {
  return sceneId === COIN_THROW && characterId === 'krakow-andrzej' && progress < COIN_GULP ? .4 : undefined;
}

/** Estimated quote window on the existing weighted subtitle clock (no forced alignment stored). */
export function gateQuoteWindow(text: string): { from: number; to: number } | undefined {
  const start = text.indexOf('„');
  const end = text.indexOf('”', start + 1);
  if (start < 0 || end <= start) return undefined;
  const words = [...text.matchAll(/\S+/g)];
  const weight = (word: string) => Math.max(2.2, word.length) + (/[.!?…]$/.test(word) ? 3.5 : /[,;:–—]$/.test(word) ? 1.8 : 0);
  let total = 0, before = 0, through = 0;
  for (const word of words) {
    const w = weight(word[0]);
    total += w;
    if (word.index! + word[0].length <= start) before += w;
    if (word.index! <= end) through += w;
  }
  // Owner playback review: the subtitle estimate starts on “i krzyknął”.
  // Delay by that lead-in's weight, keeping audio and scene duration untouched.
  const leadIn = /i\s+krzyknął:\s*$/i.exec(text.slice(0, start));
  const correction = leadIn ? leadIn[0].trim().split(/\s+/).reduce((sum, word) => sum + weight(word), 0) : 0;
  return total > 0 ? { from: Math.min((before + correction) / total, through / total), to: through / total } : undefined;
}

/** Pass the existing audio/text lip envelope only during Andrzej's quoted line. */
export function gateDialogueMouth(scene: Scene, characterId: string, time: number, duration: number, envelope: number): number | undefined {
  if (scene.id !== GATE_CALL || characterId !== 'krakow-andrzej') return undefined;
  const window = gateQuoteWindow(scene.text);
  const p = time / Math.max(.4, duration);
  return window && p >= window.from && p < window.to && time < duration ? Math.max(0, Math.min(1, envelope)) : 0;
}
