import type { Scene } from '../types/studio';

/**
 * Kłódka sceny (#6).
 *
 * Scena zablokowana ma zamrożone wszystko: tekst, głos, ustawienie postaci,
 * tło, kamerę, czas trwania, przycięcie audio, notatki. Wolno zmienić wyłącznie
 * samo `locked`, żeby dało się ją odblokować.
 *
 * Blokada jest czysto lokalna (pole `Scene.locked`), więc nie zmienia renderu:
 * podgląd i eksport wyglądają identycznie, tylko panel przestaje przyjmować edycje.
 */

/** Jedyne pole, które wolno ruszyć w zablokowanej scenie. */
export const LOCK_FIELD = 'locked' as const;

export type SceneLockPatch = Partial<Scene>;

export function isSceneLocked(scene: Pick<Scene, 'locked'> | null | undefined): boolean {
  return Boolean(scene && scene.locked);
}

/** Sceny zablokowane w kolejności odcinka. */
export function lockedSceneIds(scenes: Array<Pick<Scene, 'id' | 'locked'>>): string[] {
  return scenes.filter((scene) => isSceneLocked(scene)).map((scene) => scene.id);
}

export function lockedSceneCount(scenes: Array<Pick<Scene, 'locked'>>): number {
  return scenes.reduce((sum, scene) => sum + (isSceneLocked(scene) ? 1 : 0), 0);
}

/**
 * Czy wolno nałożyć ten patch? W zablokowanej scenie tylko `locked`
 * (i to nie razem z innymi polami — inaczej dałoby się przemycić edycję).
 */
export function canEditScene(
  scene: Pick<Scene, 'locked'> | null | undefined,
  patch: SceneLockPatch
): boolean {
  if (!isSceneLocked(scene)) return true;
  const keys = Object.keys(patch ?? {});
  return keys.length > 0 && keys.every((key) => key === LOCK_FIELD);
}

/** Nowa scena z ustawioną kłódką (nie mutuje wejścia). */
export function withSceneLock<T extends Scene>(scene: T, locked: boolean): T {
  return { ...scene, locked: locked ? true : undefined };
}

export function toggleSceneLock<T extends Scene>(scene: T): T {
  return withSceneLock(scene, !isSceneLocked(scene));
}

/** Podpowiedź do tooltipa / paska panelu. */
export function describeSceneLock(scene: Pick<Scene, 'locked'> | null | undefined): string {
  return isSceneLocked(scene)
    ? 'Scena zablokowana — odblokuj kłódką, żeby cokolwiek zmienić'
    : 'Zablokuj scenę, żeby nie ruszyć jej przez pomyłkę';
}

/** Pierwsza niezablokowana scena od `fromIndex` w prawo (z zawijaniem) albo null. */
export function nextUnlockedSceneId(
  scenes: Array<Pick<Scene, 'id' | 'locked'>>,
  fromIndex = 0
): string | null {
  const n = scenes.length;
  if (n === 0) return null;
  const start = ((fromIndex % n) + n) % n;
  for (let step = 0; step < n; step += 1) {
    const scene = scenes[(start + step) % n];
    if (!isSceneLocked(scene)) return scene.id;
  }
  return null;
}

/** Odblokuj wszystko — awaryjne wyjście, gdy wszystkie sceny zamknięte. */
export function unlockAllScenes<T extends Scene>(scenes: T[]): T[] {
  return scenes.map((scene) => (isSceneLocked(scene) ? withSceneLock(scene, false) : scene));
}
