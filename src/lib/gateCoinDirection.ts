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
  return sceneId === COIN_THROW && characterId === 'krakow-andrzej' && progress < COIN_GULP ? 1 : undefined;
}
